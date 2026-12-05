import PragmaSystem from "@pragma/system";
import Time from "@engine/time";
import { debug } from "@debug";
import SaveGame, { reloadInto } from "../../game/save/saveGame";
import { readSave, uuidOf, type LoadedSave } from "../../game/save/saveFile";
import { CAMP_STORE, LOADED_SAVE } from "../../game/sceneData";
import { RESOURCE_IDS, RESOURCES } from "../../game/content/resources";
import { StoryEventID } from "../../game/content/events/storyEvents";
import Calendar from "../../game/systems/core/calendar";
import Conditions from "../../game/systems/core/conditions";
import Glossary from "../../game/systems/core/glossary";
import Phases from "../../game/systems/core/phases";
import PlayerStats from "../../game/systems/core/playerStats";
import Quests from "../../game/systems/core/quests";
import StoryEvents from "../../game/systems/core/storyEvents";
import Inbox from "../../game/systems/ui/inbox";
import Roster from "../../game/systems/dwarfs/roster";
import Stations from "../../game/systems/mine/stations";
import Buildings from "../../game/systems/mine/buildings";
import Effects from "../../game/components/dwarfs/effects";
import Morale from "../../game/components/dwarfs/morale";
import Storage from "../../game/components/common/storage";
import { BuildingsID } from "../../game/content/structures";
import { toast } from "../../game/ui/elements/toast";
import type { SaveLocation } from "../../../types/save";
import { action, control, page, values } from "../pages";

// check: the check's save and the game as it was, waiting across the reload; settle: frames for the
// loaded actors to spawn
const SAVE_DEBUG = {
  check: "saveCheck",
  before: "saveCheckBefore",
  paused: "saveCheckPaused",
  settle: 2,
};

type Snapshot = Record<string, string>;

// the check runs with the game time stopped, the loaded game must not move on before it's compared
export default class SaveDebug extends PragmaSystem {
  private location: SaveLocation | undefined;
  declare private saveGame: SaveGame;

  awake(): void {
    this.saveGame = this.scene.getSystem(SaveGame);
    void window.API.SAVE.location().then((location) => (this.location = location));
    page("save", "save", "Save", "Save the game into its slot, load the newest save of the slot, or check that a save loads back whole.", () => [
      values("Where", "game.save.where", [
        { key: "slot", control: control.info, get: () => this.saveGame.slotName },
        { key: "folder", control: control.info, get: () => this.location?.folder ?? "…" },
        { key: "fallback", control: control.info, get: () => this.location?.fallback ?? false },
      ]),
      action("save", "save", "Save now", [], () => void this.save()),
      action("save", "load", "Load the newest", [], () => void this.loadNewest()),
      action("save", "check", "Check: save, load, compare", [], () => void this.startCheck()),
    ], true);
    const checked = sessionStorage.getItem(SAVE_DEBUG.check);
    const before = sessionStorage.getItem(SAVE_DEBUG.before);
    const pausedBefore = sessionStorage.getItem(SAVE_DEBUG.paused) === "true";
    const loaded = this.scene.sharedData.get(LOADED_SAVE);
    sessionStorage.removeItem(SAVE_DEBUG.check);
    sessionStorage.removeItem(SAVE_DEBUG.before);
    sessionStorage.removeItem(SAVE_DEBUG.paused);
    if (checked === null || before === null || loaded === undefined) return;
    Time.setPaused(true);
    const check = this;
    this.startCoroutine(function* (co) {
      yield co.waitFrames(SAVE_DEBUG.settle);
      yield co.waitPromise(check.finishCheck(checked, loaded, JSON.parse(before) as Snapshot));
      Time.setPaused(pausedBefore);
    }, { time: "real" });
  }

  private async save() {
    const name = await this.saveGame.save("manual");
    if (name === undefined) toast("Can't save now", "error");
    else toast(`Saved: ${name}`, "success");
  }

  private async loadNewest() {
    const saves = await window.API.SAVE.list(this.saveGame.slotName);
    if (saves.length === 0) {
      toast("No saves in this slot", "error");
      return;
    }
    reloadInto({ slot: this.saveGame.slotName, name: saves[0].name });
  }

  private async startCheck() {
    const pausedBefore = Time.getPaused();
    Time.setPaused(true);
    const before = this.snapshot();
    const name = await this.saveGame.save("check");
    if (name === undefined) {
      Time.setPaused(pausedBefore);
      toast("Can't save now", "error");
      return;
    }
    sessionStorage.setItem(SAVE_DEBUG.check, name);
    sessionStorage.setItem(SAVE_DEBUG.before, JSON.stringify(before));
    sessionStorage.setItem(SAVE_DEBUG.paused, String(pausedBefore));
    reloadInto({ slot: this.saveGame.slotName, name: name });
  }

  // 1: the loaded game saved again gives the same sections, byte for byte (what's saved loads back);
  // 2: what the game shows is the same as before the save (what's not saved at all)
  private async finishCheck(checked: string, loaded: LoadedSave, before: Snapshot) {
    try {
      const again = await readSave(await this.saveGame.serialize("check"));
      const problems: string[] = [];
      for (const tag of new Set([...loaded.tags, ...again.tags])) {
        const difference = this.compareBytes(loaded.bytesOf(tag), again.bytesOf(tag));
        if (difference !== undefined) problems.push(`section ${tag}: ${difference}`);
      }
      const after = this.snapshot();
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (before[key] !== after[key]) problems.push(`${key}: ${before[key] ?? "—"} → ${after[key] ?? "—"}`);
      }
      if (problems.length === 0) {
        debug.log.log(`Save check: ${loaded.tags.length} sections and ${Object.keys(after).length} values came back whole`);
        toast("Save check: OK", "success");
        return;
      }
      for (const problem of problems) debug.log.error(`Save check: ${problem}`);
      toast(`Save check: ${problems.length} differences, see the log`, "error");
    } finally {
      await window.API.SAVE.remove(this.saveGame.slotName, checked).catch(() => undefined);
    }
  }

  private compareBytes(before: Uint8Array | undefined, after: Uint8Array | undefined) {
    if (before === undefined) return "only in the new save";
    if (after === undefined) return "only in the loaded save";
    const length = Math.min(before.byteLength, after.byteLength);
    for (let index = 0; index < length; index++)
      if (before[index] !== after[index]) return `differs from byte ${index}`;
    if (before.byteLength !== after.byteLength) return `${before.byteLength} bytes, now ${after.byteLength}`;
    return undefined;
  }

  // alarms and watched conditions: counted, their owners set them again on a load
  private snapshot(): Snapshot {
    const values: Snapshot = {};
    const count = (key: string) => (values[key] = String(Number(values[key] ?? 0) + 1));
    const calendar = this.scene.getSystem(Calendar);
    values["time"] = `day ${calendar.day} ${calendar.hour}:00`;
    for (const alarm of calendar.alarmList) count(`alarm at ${alarm.at ?? "its condition"}`);
    for (const watched of this.scene.getSystem(Conditions).watchedList)
      count(`condition ${watched.condition.describe()} ${watched.met ? "met" : "not met"}`);
    const store = this.scene.sharedData.require(CAMP_STORE);
    for (const id of RESOURCE_IDS) if (store.get(id) !== 0) values[`store ${RESOURCES[id].name}`] = String(store.get(id));
    const quests = this.scene.getSystem(Quests);
    for (const entry of [...quests.activeList, ...quests.archiveList]) values[`quest ${entry.def.id}`] = entry.status;
    values["quests pinned"] = quests.pinnedList.map((entry) => entry.def.id).join(", ");
    const story = this.scene.getSystem(StoryEvents);
    for (const id of story.firedList) values[`story ${StoryEventID[id]}`] = `at ${story.pendingList.get(id)?.at ?? "fired"}`;
    const player = this.scene.getSystem(PlayerStats);
    values["director"] = player.name;
    values["plans"] = [...player.planList].sort().join(", ");
    values["mined"] = String(player.minedTotal);
    values["phase"] = String(this.scene.getSystem(Phases).current);
    const glossary = this.scene.getSystem(Glossary);
    values["glossary"] = `${glossary.unlockedCount} unlocked, ${glossary.unreadCount} unread`;
    const inbox = this.scene.getSystem(Inbox);
    values["inbox"] = `${inbox.entries.length} entries, ${inbox.unreadCount} unread`;
    for (const actor of this.scene.getAllActors) count(`actors ${actor.constructor.name}`);
    // the stats are summed from everything the dwarf has: equal stats, equal traits, gear, beer and the rest
    const roster = this.scene.getSystem(Roster);
    for (const dwarf of roster.dwarfs) {
      const effects = dwarf.getComponent(Effects);
      const morale = dwarf.getComponent(Morale);
      const station = roster.stationOf(dwarf)?.name ?? "-";
      values[`dwarf ${dwarf.name} (${uuidOf(dwarf).slice(0, 6)})`] =
        `${roster.stateOf(dwarf)} at ${station}, speed ${effects?.speed} power ${effects?.power} wage ${effects?.wage} ` +
        `yield ${effects?.yield} morale ${morale?.value}`;
    }
    const stations = this.scene.getSystem(Stations);
    for (const station of stations.stations)
      values[`station ${station.name} (${uuidOf(station).slice(0, 6)})`] =
        `queue ${stations.launcherOf(station).queue.length}, holds ${station.getComponent(Storage)?.stock.text}`;
    const buildings = this.scene.getSystem(Buildings);
    for (const id of buildings.builtIds) values[`building ${BuildingsID[id]}`] = String(buildings.isStanding(id));
    values["mine level"] = String(buildings.mineLevel);
    return values;
  }
}
