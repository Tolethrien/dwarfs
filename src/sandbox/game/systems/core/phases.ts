import PragmaSystem from "@pragma/system";
import type { Signal } from "@axiom/events";
import { PHASE_IDS, PHASES, PhaseID } from "../../content/phases";
import Conditions from "./conditions";
import Director from "./director";
import GameEvents from "./gameEvents";
import PlayerStats from "./playerStats";
import { savedSection, type SaveOut } from "../../save/saveFile";

export interface PhasesSignals {
  changed: Signal<PhaseID>;
}

export default class Phases extends PragmaSystem {
  private active: PhaseID = PhaseID.phase1;
  private readonly stoppers: (() => void)[] = [];
  declare private conditions: Conditions;
  declare private director: Director;
  declare private events: GameEvents;
  declare private playerStats: PlayerStats;

  awake(): void {
    this.conditions = this.scene.getSystem(Conditions);
    this.director = this.scene.getSystem(Director);
    this.events = this.scene.getSystem(GameEvents);
    this.playerStats = this.scene.getSystem(PlayerStats);
    const saved = savedSection(this.scene, "phases");
    if (saved) this.active = saved.enumId("phases");
  }

  public save(out: SaveOut) {
    out.enumId("phases", this.active);
  }

  start(): void {
    this.apply(this.active, false);
    for (const id of PHASE_IDS) {
      const requires = PHASES[id].requires;
      if (requires === undefined || id <= this.active) continue;
      this.stoppers.push(
        this.conditions.whenMet(requires, () => {
          if (id > this.active) this.set(id);
        }),
      );
    }
  }

  destroy(): void {
    for (const stop of this.stoppers) stop();
    this.stoppers.length = 0;
  }

  public get current() {
    return this.active;
  }

  public isAtLeast(phase: PhaseID) {
    return this.active >= phase;
  }

  public set(phase: PhaseID) {
    if (phase === this.active) return;
    this.active = phase;
    this.apply(phase, true);
  }

  private apply(phase: PhaseID, notify: boolean) {
    const data = PHASES[phase];
    this.director.setZone(data.cameraZone);
    if (data.unlocksPlans) {
      for (const plan of data.unlocksPlans) this.playerStats.unlock(plan);
    }
    if (notify) this.events.phase.changed.emit(phase);
  }
}
