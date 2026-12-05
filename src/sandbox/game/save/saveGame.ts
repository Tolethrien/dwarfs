import PragmaSystem from "@pragma/system";
import InputManager from "@engine/inputManager";
import Time from "@engine/time";
import { debug } from "@debug";
import { t } from "../content/locales";
import { confirm } from "../ui/elements/confirm";
import { isAnyWindowOpen, type UIWindow } from "../ui/elements/window";
import { GameMenuUI, SaveIndicator, SavesWindow } from "../ui/saves";
import type { Stock } from "../components/common/storage";
import { CAMP_STORE, LOADED_SAVE, MAP_SEED, SAVE_SLOT, WORLD } from "../sceneData";
import { StoryEventID } from "../content/events/storyEvents";
import GameEvents from "../systems/core/gameEvents";
import { toast } from "../ui/elements/toast";
import Calendar from "../systems/core/calendar";
import PlayerStats from "../systems/core/playerStats";
import Biomes from "../systems/world/biomes";
import Quests from "../systems/core/quests";
import Phases from "../systems/core/phases";
import Glossary from "../systems/core/glossary";
import Inbox from "../systems/ui/inbox";
import StoryEvents from "../systems/core/storyEvents";
import Workforce from "../systems/dwarfs/workforce";
import Buffs from "../systems/dwarfs/buffs";
import Roster from "../systems/dwarfs/roster";
import Buildings from "../systems/mine/buildings";
import Rails from "../systems/mine/rails";
import Stations from "../systems/mine/stations";
import Transport from "../systems/mine/transport";
import GameMode from "../systems/core/gameMode";
import Director from "../systems/core/director";
import type { SaveKind } from "../../../types/save";
import { loadLooseActors, looseActorSections } from "./looseActors";
import { readSave, writeSave, type SaveSection } from "./saveFile";

const SAVE_GAME = {
  pendingLoad: "pendingLoad",
};

export interface SaveRef {
  slot: string;
  name: string;
}

// what goes to a save, in this order; each owner reads its own section back when the game starts
export default class SaveGame extends PragmaSystem {
  declare private sections: readonly SaveSection[];
  declare private slot: string;
  declare private seed: number;
  declare private store: Stock;
  declare private calendar: Calendar;
  declare private playerStats: PlayerStats;
  declare private story: StoryEvents;
  declare private gameMode: GameMode;
  // an autosave waits for the first moment the game can be saved
  private autosaveDue = false;
  private saving = false;
  private askingQuickLoad = false;
  declare private menu: GameMenuUI;
  declare private saves: SavesWindow;
  declare private indicator: SaveIndicator;
  // asked from the map, its update is ours
  private dialog: UIWindow | undefined;
  // read before the windows' and modes' owners update: the Esc that closes a window or exits a mode
  // doesn't open the pause menu in the same frame
  private windowsWereOpen = false;
  private wasInGameMode = false;
  private pausedBefore = false;

  awake(): void {
    this.slot = this.scene.sharedData.require(SAVE_SLOT);
    this.seed = this.scene.sharedData.require(MAP_SEED);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.calendar = this.scene.getSystem(Calendar);
    this.playerStats = this.scene.getSystem(PlayerStats);
    const world = this.scene.sharedData.require(WORLD);
    const biomes = this.scene.getSystem(Biomes);
    const quests = this.scene.getSystem(Quests);
    const phases = this.scene.getSystem(Phases);
    const glossary = this.scene.getSystem(Glossary);
    const inbox = this.scene.getSystem(Inbox);
    this.story = this.scene.getSystem(StoryEvents);
    this.gameMode = this.scene.getSystem(GameMode);
    const workforce = this.scene.getSystem(Workforce);
    const buffs = this.scene.getSystem(Buffs);
    const roster = this.scene.getSystem(Roster);
    const buildings = this.scene.getSystem(Buildings);
    const rails = this.scene.getSystem(Rails);
    const stations = this.scene.getSystem(Stations);
    const transport = this.scene.getSystem(Transport);
    const director = this.scene.getSystem(Director);
    this.sections = [
      { tag: "world", packed: true, write: (out) => world.save(out) },
      { tag: "calendar", write: (out) => this.calendar.save(out) },
      { tag: "store", write: (out) => this.store.save(out) },
      { tag: "biomes", write: (out) => biomes.save(out) },
      { tag: "story", write: (out) => this.story.save(out) },
      { tag: "quests", write: (out) => quests.save(out) },
      { tag: "player", write: (out) => this.playerStats.save(out) },
      { tag: "phases", write: (out) => phases.save(out) },
      { tag: "glossary", write: (out) => glossary.save(out) },
      { tag: "inbox", write: (out) => inbox.save(out) },
      { tag: "workforce", write: (out) => workforce.save(out) },
      { tag: "buffs", write: (out) => buffs.save(out) },
      { tag: "roster", write: (out) => roster.save(out) },
      { tag: "buildings", write: (out) => buildings.save(out) },
      { tag: "rails", write: (out) => rails.save(out) },
      { tag: "stations", write: (out) => stations.save(out) },
      { tag: "rides", write: (out) => transport.save(out) },
      ...looseActorSections(this.scene),
      { tag: "view", write: (out) => director.save(out, this.menu.isOpen ? this.pausedBefore : Time.getPaused()) },
    ];
    loadLooseActors(this.scene);
    this.menu = new GameMenuUI({
      save: () => void this.saveWithFeedback("manual"),
      load: () => this.saves.open(),
      quit: () => confirm(this.menu.window, t("menu", "game.quitQuestion"), () => location.reload()),
      onClose: () => Time.setPaused(this.pausedBefore),
    });
    this.saves = new SavesWindow({ slot: this.slot, owner: this.menu.window, load: (save) => reloadInto(save) });
    this.indicator = new SaveIndicator();
    const events = this.scene.getSystem(GameEvents);
    this.connect(events.calendar.dayStarted, (day) => {
      if (day.day > 1) this.autosaveDue = true;
    });
    this.connect(events.story.ended, (id) => {
      if (id === StoryEventID.intro) this.autosaveDue = true;
    });
  }

  // every owner read its section in awake: drop the decompressed save buffers from memory
  start(): void {
    this.scene.sharedData.delete(LOADED_SAVE);
  }

  destroy(): void {
    this.indicator.destroy();
  }

  preUpdate(): void {
    this.windowsWereOpen = isAnyWindowOpen();
    this.wasInGameMode = this.gameMode.is("game");
  }

  update(): void {
    this.menu.update();
    this.dialog?.update();
    if (InputManager.onActionPressed("quickSave")) void this.saveWithFeedback("quick");
    if (InputManager.onActionPressed("quickLoad")) void this.askQuickLoad();
    if (InputManager.onActionPressed("gameMenu") && this.wasInGameMode && !this.windowsWereOpen) this.openMenu();
    if (!this.autosaveDue || !this.canSave || this.saving) return;
    this.autosaveDue = false;
    void this.saveWithFeedback("auto");
  }

  private openMenu() {
    this.pausedBefore = Time.getPaused();
    Time.setPaused(true);
    this.menu.open();
  }

  private async saveWithFeedback(kind: SaveKind) {
    if (this.saving) return;
    if (!this.canSave) {
      toast(t("menu", "cantSave"), "error");
      return;
    }
    this.indicator.show();
    try {
      await this.save(kind);
    } catch (error) {
      debug.log.error(`Failed to save (${kind}): ${String(error)}`);
      toast(t("menu", "saveFailed"), "error");
    } finally {
      this.indicator.hide();
    }
  }

  private async askQuickLoad() {
    if (this.askingQuickLoad || this.menu.isOpen || this.dialog?.isOpen) return;
    this.askingQuickLoad = true;
    try {
      const quick = (await window.API.SAVE.list(this.slot)).find((save) => save.kind === "quick");
      if (quick === undefined) {
        toast(t("menu", "noQuickSave"), "info");
        return;
      }
      if (this.menu.isOpen) return;
      this.dialog = confirm(undefined, t("menu", "game.quickLoadQuestion"), () =>
        reloadInto({ slot: this.slot, name: quick.name }),
      );
    } finally {
      this.askingQuickLoad = false;
    }
  }

  public get slotName() {
    return this.slot;
  }

  public serialize(kind: SaveKind) {
    return writeSave(
      {
        kind: kind,
        savedAt: Date.now(),
        seed: this.seed,
        director: this.playerStats.name,
        day: this.calendar.day,
        hour: this.calendar.hour,
      },
      this.sections,
    );
  }

  // not in a cutscene or a popup, nor while piloting a probe
  public get canSave() {
    return !this.story.blocksSave && !this.gameMode.is("cutscene") && !this.gameMode.is("pilot");
  }

  // the file's name, undefined when the game can't be saved now
  public async save(kind: SaveKind) {
    if (!this.canSave || this.saving) return undefined;
    this.saving = true;
    try {
      return await window.API.SAVE.write(this.slot, kind, await this.serialize(kind));
    } finally {
      this.saving = false;
    }
  }
}

export async function openSave(save: SaveRef) {
  return readSave(await window.API.SAVE.read(save.slot, save.name));
}

// the game scene can't take itself down yet: a load from the game reloads the window, and the setup
// picks the save up instead of opening the menu
export function reloadInto(save: SaveRef) {
  sessionStorage.setItem(SAVE_GAME.pendingLoad, JSON.stringify(save));
  location.reload();
}

export function takePendingLoad(): SaveRef | undefined {
  const pending = sessionStorage.getItem(SAVE_GAME.pendingLoad);
  if (pending === null) return undefined;
  sessionStorage.removeItem(SAVE_GAME.pendingLoad);
  return JSON.parse(pending) as SaveRef;
}
