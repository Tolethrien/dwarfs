import PragmaSystem from "@pragma/system";
import type { Signal } from "@axiom/events";
import InputManager from "@engine/inputManager";
import Time from "@engine/time";
import type Coroutine from "@engine/coroutines/coroutine";
import { assert } from "@axiom/utils";
import { introAhead, STORY_EVENTS, StoryEventID } from "../../content/events/storyEvents";
import { BuildingsID } from "../../content/structures";
import type Shaft from "../../actors/shaft";
import Tavern from "../../components/buildings/tavern";
import StoryUI, { type StoryPopup } from "../../ui/story";
import type { UIWindow } from "../../ui/elements/window";
import { showHud } from "../../ui/hud";
import { muteToasts } from "../../ui/elements/toast";
import Conditions from "./conditions";
import GameEvents from "./gameEvents";
import GameMode from "./gameMode";
import Glossary from "./glossary";
import Buildings from "../mine/buildings";
import Calendar, { atHour, type Alarm, type AlarmWhen } from "./calendar";
import Roster from "../dwarfs/roster";
import { savedSection, type SaveIn, type SaveOut } from "../../save/saveFile";

// skip: seconds into the black, in it after the script ends, and out of it
const STORY = {
  skip: { close: 0.6, dark: 0.3, open: 1 },
};

const STORY_EVENT_IDS = Object.values(StoryEventID).filter((id) => typeof id === "number") as StoryEventID[];

// ended: its script ran to the end, skipped too; not when the game is thrown away mid-script
export interface StorySignals {
  ended: Signal<StoryEventID>;
}

export interface StoryHold {
  pause?: boolean;
  stopClock?: boolean;
  hideHud?: boolean;
  muteToasts?: boolean;
  muteGlossary?: boolean;
  resetSpeed?: boolean;
}

// each event fires once a game, its script runs on its own, so one waiting for the player holds no
// other; only what takes the screen (the intro, a popup) goes one at a time, while the player is
// just playing with no window open
export default class StoryEvents extends PragmaSystem {
  public readonly ui = new StoryUI(introAhead(this.scene));
  private readonly fired = new Set<StoryEventID>();
  private readonly pending = new Map<StoryEventID, Alarm>();
  private readonly playing = new Set<StoryEventID>();
  // running when the game was saved: they play again from their start, without the popups the player
  // closed before the save (counted per running script)
  private readonly resumed: StoryEventID[] = [];
  private readonly scripts = new Map<Coroutine, StoryEventID>();
  private readonly popupsShown = new Map<StoryEventID, number>();
  private readonly popupsSeen = new Map<StoryEventID, number>();
  private readonly stoppers = new Map<StoryEventID, () => void>();
  private busy = false;
  private skippable: { key: string; script: Coroutine } | undefined;
  declare private buildings: Buildings;
  declare private gameMode: GameMode;
  declare private roster: Roster;
  declare private calendar: Calendar;
  declare private conditions: Conditions;
  declare private glossary: Glossary;
  declare private events: GameEvents;

  constructor(
    internal: InternalPSProps,
    public readonly shaft: Shaft,
  ) {
    super(internal);
  }

  awake(): void {
    this.buildings = this.scene.getSystem(Buildings);
    this.gameMode = this.scene.getSystem(GameMode);
    this.roster = this.scene.getSystem(Roster);
    this.calendar = this.scene.getSystem(Calendar);
    this.conditions = this.scene.getSystem(Conditions);
    this.glossary = this.scene.getSystem(Glossary);
    this.events = this.scene.getSystem(GameEvents);
    const saved = savedSection(this.scene, "story");
    if (saved) this.load(saved);
  }

  start(): void {
    for (const id of STORY_EVENT_IDS) {
      if (STORY_EVENTS[id].disabled) continue;
      const when = STORY_EVENTS[id].when;
      if (when === undefined || this.fired.has(id)) continue;
      const stop = this.conditions.whenMet(when, () => this.trigger(id));
      if (!this.fired.has(id)) this.stoppers.set(id, stop);
    }
    for (const id of STORY_EVENT_IDS) {
      if (STORY_EVENTS[id].disabled) continue;
      if (STORY_EVENTS[id].when === undefined) this.trigger(id);
    }
    for (const id of this.resumed.splice(0)) this.play(id);
  }

  // the intro, and whatever takes the screen, can't be saved halfway
  public get blocksSave() {
    return this.busy || this.playing.has(StoryEventID.intro);
  }

  // fired: played, waiting for its hour or running
  public save(out: SaveOut) {
    out.list(this.fired, (id) => {
      out.enumId("story", id);
      out.optional(this.pending.get(id)?.at);
      out.bool(this.playing.has(id));
      out.u8(this.popupsShown.get(id) ?? 0);
    });
  }

  private load(saved: SaveIn) {
    saved.readEach(() => {
      const id = saved.tryEnumId("story");
      const at = saved.optional();
      const playing = saved.bool();
      const shown = saved.u8();
      if (id === undefined) return;
      this.fired.add(id);
      if (at !== undefined) this.schedule(id, atHour(at));
      else if (playing) {
        this.resumed.push(id);
        this.popupsSeen.set(id, shown);
      }
    });
  }

  update(): void {
    const active = this.skippable;
    if (active !== undefined) {
      // dev-only for testing cutscenes, remove before final release
      if (InputManager.onActionPressed("pauseCutscene")) {
        if (active.script.isPaused) active.script.resume();
        else active.script.pause();
      } else if (!active.script.isPaused && InputManager.onActionPressed("skipStep")) {
        this.skipCoroutineWait(active.key);
      }
    }
    this.ui.update();
  }

  destroy(): void {
    for (const stop of this.stoppers.values()) stop();
    this.stoppers.clear();
    for (const alarm of this.pending.values()) alarm.cancel();
    this.pending.clear();
    this.ui.destroy();
  }

  public get firedList(): ReadonlySet<StoryEventID> {
    return this.fired;
  }

  public get pendingList(): ReadonlyMap<StoryEventID, Alarm> {
    return this.pending;
  }

  public playNow(id: StoryEventID) {
    this.markDone(id);
    this.play(id);
  }

  public markDone(id: StoryEventID) {
    this.fired.add(id);
    this.stoppers.get(id)?.();
    this.stoppers.delete(id);
    this.pending.get(id)?.cancel();
    this.pending.delete(id);
  }

  public skipEvent(id: StoryEventID) {
    this.markDone(id);
    this.skipCoroutine(`story ${StoryEventID[id]}`);
  }

  // the screen is taken and no input goes to the game: no camera, and no Tab, which would close
  // every window; for co.take, it gives everything back when the script ends, stops or is skipped
  public hold(options: StoryHold) {
    assert(!this.busy, "The screen is held twice");
    const paused = Time.getPaused();
    if (options.pause) Time.setPaused(true);
    if (options.stopClock) this.calendar.isRunning = false;
    if (options.hideHud) showHud(false);
    if (options.muteToasts) muteToasts(true);
    if (options.muteGlossary) this.glossary.enabled = false;
    this.gameMode.set("cutscene");
    this.busy = true;
    let held = true;
    return {
      release: () => {
        if (!held) return;
        held = false;
        this.busy = false;
        // the intro ends with the player shooting: build or shoot mode stays as it is
        if (this.gameMode.is("cutscene")) this.gameMode.set("game");
        if (options.resetSpeed) {
          Time.setTimeSpeed(1);
          Time.setPaused(false);
        } else if (options.pause) Time.setPaused(paused);
        if (options.stopClock) this.calendar.isRunning = true;
        if (options.hideHud) showHud(true);
        if (options.muteToasts) muteToasts(false);
        if (options.muteGlossary) this.glossary.enabled = true;
      },
    };
  }

  // over a window, it waits for that window open instead of for none
  public *popup(co: Coroutine, popup: StoryPopup, over?: UIWindow) {
    const id = this.scripts.get(co);
    const index = id === undefined ? 0 : (this.popupsShown.get(id) ?? 0);
    if (id !== undefined && index < (this.popupsSeen.get(id) ?? 0)) {
      this.popupsShown.set(id, index + 1);
      return;
    }
    yield co.waitUntil(() => this.canShow(over));
    const hold = co.take(this.hold({ pause: true }));
    yield this.ui.popup(popup, over);
    hold.release();
    if (id !== undefined) this.popupsShown.set(id, index + 1);
  }

  public startMorale() {
    this.roster.beginMorale();
  }

  public get tavernWindow() {
    const tavern = this.tavern();
    assert(tavern !== undefined, "No tavern to show a popup over");
    return tavern.uiWindow;
  }

  private tavern() {
    const actor = this.buildings.actorOf(BuildingsID.tavern);
    return actor?.getComponent(Tavern);
  }

  private canShow(over?: UIWindow) {
    if (this.busy || !this.gameMode.is("game")) return false;
    return over === undefined || over.isOpen;
  }

  private play(id: StoryEventID) {
    const event = STORY_EVENTS[id];
    const key = `story ${StoryEventID[id]}`;
    const story = this;
    this.playing.add(id);
    const script = this.startCoroutine(
      function* (co) {
        story.scripts.set(co, id);
        co.defer(() => {
          story.playing.delete(id);
          story.scripts.delete(co);
          story.popupsShown.delete(id);
          story.popupsSeen.delete(id);
        });
        if (event.skippable) {
          story.skippable = { key: key, script: co };
          story.ui.showSkip(() => {
            story.skippable = undefined;
            story.ui.showSkip(undefined);
            co.resume();
            story.startCoroutine((fade) => story.skip(fade, key, script), { time: "real" });
          });
          co.defer(() => {
            if (story.skippable?.key === key) story.skippable = undefined;
            story.ui.showSkip(undefined);
          });
        }
        yield* event.play(co, story);
        story.playing.delete(id);
        story.events.story.ended.emit(id);
      },
      { key: key, time: event.time ?? "real" },
    );
  }

  // the script runs to its end in the dark, the game comes back already as it left it
  private *skip(co: Coroutine, key: string, script: Coroutine) {
    const skip = STORY.skip;
    const curtain = this.ui.skipCurtain;
    yield curtain.darken(skip.close * 1000);
    this.skipCoroutine(key);
    yield co.waitUntil(() => script.done);
    yield co.waitSeconds(skip.dark);
    yield curtain.brighten(skip.open * 1000);
  }

  private trigger(id: StoryEventID) {
    if (this.fired.has(id)) return;
    this.fired.add(id);
    this.stoppers.delete(id);
    const event = STORY_EVENTS[id];
    let alarm = event.at;
    if (alarm === undefined && event.after !== undefined) alarm = { after: event.after };
    if (alarm === undefined) {
      this.play(id);
      return;
    }
    this.schedule(id, alarm);
  }

  private schedule(id: StoryEventID, when: AlarmWhen) {
    const alarm = this.calendar.tryAlarm(when, () => {
      this.pending.delete(id);
      this.play(id);
    });
    if (alarm !== undefined) this.pending.set(id, alarm);
  }
}
