import PragmaComponent from "@pragma/component";
import { assert } from "@axiom/utils";
import type { Signal } from "@axiom/events";
import type Dwarf from "../../actors/dwarf";
import Calendar, { atHour, type Alarm } from "../../systems/core/calendar";
import GameEvents from "../../systems/core/gameEvents";
import Drinker from "./drinker";
import Ball from "./ball";
import Seniority from "./seniority";
import type { SaveIn, SaveOut } from "../../save/saveFile";

export interface ShiftSignals {
  shiftEnded: Signal<Dwarf>;
}

export default class Shift extends PragmaComponent {
  private hours = 0;
  private startedAt = 0;
  private alarm: Alarm | undefined;
  // a loaded shift ends when it would have, not hours after the load
  private loadedEnd: number | undefined;
  declare private events: GameEvents;
  declare private calendar: Calendar;

  awake(): void {
    this.events = this.scene.getSystem(GameEvents);
    this.calendar = this.scene.getSystem(Calendar);
  }

  public begin(hours: number) {
    this.hours = hours;
  }

  public get length() {
    return this.hours;
  }

  public get endsAt() {
    return this.alarm?.at;
  }

  start(): void {
    if (this.hours === 0) return;
    const loadedEnd = this.loadedEnd;
    this.loadedEnd = undefined;
    if (loadedEnd !== undefined) {
      this.alarm = this.calendar.alarm(atHour(loadedEnd), () => this.end());
      return;
    }
    this.startedAt = this.calendar.time;
    this.alarm = this.calendar.alarm({ after: this.hours }, () => this.end());
  }

  public save(out: SaveOut) {
    out.f64(this.hours);
    out.f64(this.startedAt);
    out.optional(this.alarm?.at);
  }

  public load(saved: SaveIn) {
    this.hours = saved.f64();
    this.startedAt = saved.f64();
    this.loadedEnd = saved.optional();
  }

  destroy(): void {
    this.alarm?.cancel();
    this.alarm = undefined;
    this.hours = 0;
  }

  public cutShort() {
    assert(this.alarm !== undefined, `Dwarf ${this.actor.ID.description} has no shift to cut short`);
    this.alarm.cancel();
    this.end();
  }

  // it stays in the scene for the ride home, the next spawn mustn't begin the shift again
  private end() {
    this.alarm = undefined;
    this.hours = 0;
    const seniority = this.getSibling(Seniority);
    assert(seniority !== undefined, `Shift needs Seniority on actor: ${this.actor.ID.description}`);
    seniority.work(this.calendar.time - this.startedAt);
    const drinker = this.getSibling(Drinker);
    assert(drinker !== undefined, `Shift needs Drinker on actor: ${this.actor.ID.description}`);
    drinker.empty();
    const ball = this.getSibling(Ball);
    assert(ball !== undefined, `Shift needs Ball on actor: ${this.actor.ID.description}`);
    ball.land();
    this.events.dwarfs.shiftEnded.emit(this.actor as Dwarf);
  }
}
