import PragmaSystem from "@pragma/system";
import type { Signal } from "@axiom/events";
import type { Stock } from "../../components/common/storage";
import { QUESTS, questCategoryOf, type QuestDef } from "../../content/quests";
import { FlowID } from "../../content/resources";
import type { ObjectiveState } from "../../quests/objective";
import { CAMP_STORE, QUEST_LOG } from "../../sceneData";
import { toast } from "../../ui/elements/toast";
import QuestsHud from "../../ui/hud/quests";
import GameUI from "../ui/gameUI";
import Inbox from "../ui/inbox";
import Calendar, { atHour, type Alarm, type AlarmWhen } from "./calendar";
import Conditions from "./conditions";
import GameEvents from "./gameEvents";
import PlayerStats from "./playerStats";
import { savedSection, type SaveIn, type SaveOut } from "../../save/saveFile";

export const QUESTS_CONFIG = {
  maxPinned: 3,
};

const QUEST_STATUSES = ["active", "ready", "completed", "failed"] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];

export interface QuestsSignals {
  activated: Signal<string>;
  ready: Signal<string>;
  completed: Signal<string>;
  failed: Signal<string>;
  changed: Signal<void>;
}

export interface QuestEntry {
  readonly def: QuestDef;
  readonly status: QuestStatus;
  readonly objectives: readonly ObjectiveState[];
  readonly startedDay: number;
  readonly startedHour: number;
  readonly finishedDay?: number;
  readonly finishedHour?: number;
  readonly deadlineAt?: number;
}

interface LiveQuest {
  def: QuestDef;
  status: QuestStatus;
  objectives: ObjectiveState[];
  startedDay: number;
  startedHour: number;
  finishedDay?: number;
  finishedHour?: number;
  deadlineAt?: number;
  alarm?: Alarm;
  notifiedReady: boolean;
}

export default class Quests extends PragmaSystem {
  private readonly entries = new Map<string, LiveQuest>();
  private readonly pinned: string[] = [];
  private readonly archiveOrder: string[] = [];
  private readonly stoppers = new Map<string, () => void>();
  private readonly pending = new Map<string, Alarm>();
  private changes = 0;
  private pendingFocus: string | undefined;
  // a loaded quest's own counts, its objectives are made in start, once every system is loaded
  private readonly restoring = new Map<string, (number | undefined)[]>();
  declare private events: GameEvents;
  declare private conditions: Conditions;
  declare private calendar: Calendar;
  declare private playerStats: PlayerStats;
  declare private inbox: Inbox;
  declare private gameUI: GameUI;
  declare private store: Stock;
  declare private tracker: QuestsHud;

  awake(): void {
    this.events = this.scene.getSystem(GameEvents);
    this.conditions = this.scene.getSystem(Conditions);
    this.calendar = this.scene.getSystem(Calendar);
    this.playerStats = this.scene.getSystem(PlayerStats);
    this.inbox = this.scene.getSystem(Inbox);
    this.gameUI = this.scene.getSystem(GameUI);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.scene.sharedData.add(QUEST_LOG, this);
    this.tracker = new QuestsHud(this, (id) => this.openInJournal(id));
    const saved = savedSection(this.scene, "quests");
    if (saved) this.load(saved);
  }

  update(): void {
    this.tracker.update();
  }

  start(): void {
    for (const [id, counts] of this.restoring) this.makeObjectives(this.entries.get(id) as LiveQuest, counts);
    this.restoring.clear();
    for (const def of QUESTS) {
      if (this.entries.has(def.id) || this.pending.has(def.id)) continue;
      if (def.when === undefined) {
        this.schedule(def, false);
        continue;
      }
      const stop = this.conditions.whenMet(def.when, () => {
        this.stoppers.delete(def.id);
        this.schedule(def, true);
      });
      if (!this.entries.has(def.id) && !this.pending.has(def.id)) this.stoppers.set(def.id, stop);
    }
  }

  destroy(): void {
    this.tracker.destroy();
    for (const stop of this.stoppers.values()) stop();
    this.stoppers.clear();
    for (const alarm of this.pending.values()) alarm.cancel();
    this.pending.clear();
    for (const entry of this.entries.values()) this.cleanup(entry);
    this.entries.clear();
    this.pinned.length = 0;
    this.archiveOrder.length = 0;
  }

  public get version() {
    return this.changes;
  }

  public get activeList(): readonly QuestEntry[] {
    const list: QuestEntry[] = [];
    for (const entry of this.entries.values()) {
      if (entry.status === "active" || entry.status === "ready") list.push(entry);
    }
    return list;
  }

  public get archiveList(): readonly QuestEntry[] {
    const list: QuestEntry[] = [];
    for (const id of this.archiveOrder) {
      const entry = this.entries.get(id);
      if (entry) list.push(entry);
    }
    return list;
  }

  public get pinnedList(): readonly QuestEntry[] {
    const list: QuestEntry[] = [];
    for (const id of this.pinned) {
      const entry = this.entries.get(id);
      if (entry && (entry.status === "active" || entry.status === "ready")) list.push(entry);
    }
    return list;
  }

  public get readyCount() {
    let count = 0;
    for (const entry of this.entries.values()) {
      if (entry.status === "ready") count++;
    }
    return count;
  }

  public get(id: string): QuestEntry | undefined {
    return this.entries.get(id);
  }

  public isActive(id: string) {
    const status = this.entries.get(id)?.status;
    return status === "active" || status === "ready";
  }

  public isCompleted(id: string) {
    return this.entries.get(id)?.status === "completed";
  }

  public isPinned(id: string) {
    return this.pinned.includes(id);
  }

  public canPin(id: string) {
    return this.isActive(id) && !this.isPinned(id) && this.pinned.length < QUESTS_CONFIG.maxPinned;
  }

  public hoursLeft(entry: QuestEntry) {
    if (entry.deadlineAt === undefined) return undefined;
    return Math.max(0, entry.deadlineAt - this.calendar.time);
  }

  public openInJournal(id: string) {
    this.pendingFocus = id;
    this.gameUI.open("quests");
  }

  public consumeFocus() {
    const id = this.pendingFocus;
    this.pendingFocus = undefined;
    return id;
  }

  public accept(def: QuestDef) {
    if (this.entries.has(def.id)) return false;
    this.activate(def);
    return true;
  }

  public pin(id: string) {
    if (!this.canPin(id)) return false;
    this.pinned.push(id);
    this.notifyChanged();
    return true;
  }

  public unpin(id: string) {
    const index = this.pinned.indexOf(id);
    if (index === -1) return false;
    this.pinned.splice(index, 1);
    this.notifyChanged();
    return true;
  }

  public togglePin(id: string) {
    if (this.isPinned(id)) return this.unpin(id);
    return this.pin(id);
  }

  public claim(id: string) {
    const entry = this.entries.get(id);
    if (!entry || entry.status !== "ready") return false;
    if (!entry.objectives.every((objective) => objective.isMet())) {
      this.recheck(entry);
      return false;
    }
    for (const objective of entry.objectives) {
      if (objective.consume && !objective.consume()) {
        this.recheck(entry);
        return false;
      }
    }
    this.cleanup(entry);
    this.removePin(id);
    entry.status = "completed";
    entry.finishedDay = this.calendar.day;
    entry.finishedHour = this.calendar.hour;
    this.archiveOrder.unshift(id);
    this.grantRewards(entry.def);
    this.events.quests.completed.emit(id);
    this.notifyChanged();
    toast(`Quest completed: ${entry.def.title}`, "success");
    return true;
  }

  public fail(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return false;
    if (entry.status !== "active" && entry.status !== "ready") return false;
    this.cleanup(entry);
    this.removePin(id);
    entry.status = "failed";
    entry.finishedDay = this.calendar.day;
    entry.finishedHour = this.calendar.hour;
    this.archiveOrder.unshift(id);
    this.events.quests.failed.emit(id);
    this.notifyChanged();
    toast(`Quest failed: ${entry.def.title}`, "error");
    this.inbox.push({ kind: "warning", title: `Quest failed: ${entry.def.title}` });
    return true;
  }

  public save(out: SaveOut) {
    out.list([...this.entries.values()], (entry) => {
      out.string(entry.def.id);
      out.string(entry.status);
      out.u32(entry.startedDay);
      out.u8(entry.startedHour);
      out.optional(entry.finishedDay);
      out.optional(entry.finishedHour);
      out.optional(entry.deadlineAt);
      out.bool(entry.notifiedReady);
      const objectives = isLive(entry.status) ? entry.objectives : [];
      out.list(objectives, (objective) => out.optional(objective.save?.()));
    });
    out.list(this.pinned, (id) => out.string(id));
    out.list(this.archiveOrder, (id) => out.string(id));
    out.map(this.pending, (id, alarm) => {
      out.string(id);
      out.optional(alarm.at);
    });
  }

  // a quest gone from the game is dropped
  private load(saved: SaveIn) {
    saved.readEach(() => {
      const id = saved.string();
      const entry = {
        status: saved.oneOf(QUEST_STATUSES),
        startedDay: saved.u32(),
        startedHour: saved.u8(),
        finishedDay: saved.optional(),
        finishedHour: saved.optional(),
        deadlineAt: saved.optional(),
        notifiedReady: saved.bool(),
      };
      const counts = saved.readList(() => saved.optional());
      const def = QUESTS.find((quest) => quest.id === id);
      if (def === undefined) return;
      const quest: LiveQuest = { ...entry, def: def, objectives: [] };
      this.entries.set(id, quest);
      if (!isLive(quest.status)) return;
      this.restoring.set(id, counts);
      if (quest.deadlineAt !== undefined) {
        quest.alarm = this.calendar.tryAlarm(atHour(quest.deadlineAt), () => this.fail(id));
      }
    });
    saved.readEach(() => {
      const id = saved.string();
      if (this.entries.has(id)) this.pinned.push(id);
    });
    saved.readEach(() => {
      const id = saved.string();
      if (this.entries.has(id)) this.archiveOrder.push(id);
    });
    saved.readEach(() => {
      const id = saved.string();
      const at = saved.optional();
      const def = QUESTS.find((quest) => quest.id === id);
      if (def === undefined) return;
      if (at === undefined) this.schedule(def, true);
      else this.wait(def, atHour(at));
    });
  }

  private schedule(def: QuestDef, announce: boolean) {
    if (this.entries.has(def.id) || this.pending.has(def.id)) return;
    let alarm = def.at;
    if (alarm === undefined && def.after !== undefined) alarm = { after: def.after };
    if (alarm === undefined) {
      this.activate(def, announce);
      return;
    }
    this.wait(def, alarm);
  }

  private wait(def: QuestDef, when: AlarmWhen) {
    const alarm = this.calendar.tryAlarm(when, () => {
      this.pending.delete(def.id);
      this.activate(def, true);
    });
    if (alarm !== undefined) this.pending.set(def.id, alarm);
  }

  private activate(def: QuestDef, announce = false) {
    if (this.entries.has(def.id)) return;
    const entry: LiveQuest = {
      def: def,
      status: "active",
      objectives: [],
      startedDay: this.calendar.day,
      startedHour: this.calendar.hour,
      notifiedReady: false,
    };
    this.entries.set(def.id, entry);
    entry.objectives = def.objectives.map((objective) => objective.create(this.scene, () => this.recheck(entry)));
    if (def.timeLimitHours !== undefined) {
      const alarm = this.calendar.alarm({ after: def.timeLimitHours }, () => this.fail(def.id));
      entry.alarm = alarm;
      entry.deadlineAt = alarm.at;
    }
    const shouldAutoPin = def.autoPin ?? questCategoryOf(def.category).autoPin;
    if (shouldAutoPin) this.autoPin(def.id);
    this.events.quests.activated.emit(def.id);
    if (announce && !def.silent) {
      toast(`New quest: ${def.title}`, "info");
      if (!this.gameUI.isOpen("quests")) this.gameUI.hop("panel:quests");
    }
    this.recheck(entry);
  }

  private makeObjectives(entry: LiveQuest, counts: readonly (number | undefined)[]) {
    entry.objectives = entry.def.objectives.map((objective, index) => {
      const state = objective.create(this.scene, () => this.recheck(entry));
      const count = counts[index];
      if (count !== undefined) state.restore?.(count);
      return state;
    });
    this.recheck(entry);
  }

  private recheck(entry: LiveQuest) {
    if (entry.status !== "active" && entry.status !== "ready") return;
    const ready = entry.objectives.every((objective) => objective.isMet());
    const next: QuestStatus = ready ? "ready" : "active";
    const becameReady = next === "ready" && entry.status !== "ready";
    entry.status = next;
    this.notifyChanged();
    if (!becameReady) return;
    this.events.quests.ready.emit(entry.def.id);
    if (entry.notifiedReady) return;
    entry.notifiedReady = true;
    toast(`Quest ready: ${entry.def.title}`, "info");
    if (!this.gameUI.isOpen("quests")) this.gameUI.hop("panel:quests");
  }

  private autoPin(id: string) {
    if (this.pinned.includes(id)) return;
    if (this.pinned.length >= QUESTS_CONFIG.maxPinned) {
      const removable = this.pinned.findIndex((pinnedId) => {
        const entry = this.entries.get(pinnedId);
        return !entry || !questCategoryOf(entry.def.category).autoPin;
      });
      if (removable === -1) return;
      this.pinned.splice(removable, 1);
    }
    this.pinned.push(id);
  }

  private removePin(id: string) {
    const index = this.pinned.indexOf(id);
    if (index !== -1) this.pinned.splice(index, 1);
  }

  private grantRewards(def: QuestDef) {
    const rewards = def.rewards;
    if (!rewards) return;
    if (rewards.resources) this.store.addAll(rewards.resources, FlowID.questReward, def.title); // telemetry: flow reason
    if (rewards.plans) {
      for (const plan of rewards.plans) this.playerStats.unlock(plan);
    }
  }

  private cleanup(entry: LiveQuest) {
    entry.alarm?.cancel();
    entry.alarm = undefined;
    for (const objective of entry.objectives) objective.dispose?.();
  }

  private notifyChanged() {
    this.changes++;
    this.events.quests.changed.emit();
  }
}

function isLive(status: QuestStatus) {
  return status === "active" || status === "ready";
}
