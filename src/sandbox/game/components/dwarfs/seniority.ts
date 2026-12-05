import PragmaComponent from "@pragma/component";
import { assert } from "@axiom/utils";
import { ResourcesID, type ResourceCost } from "../../content/resources";
import type { MainTraitData } from "../../content/traits";
import { add } from "../../effects/add";
import type Effect from "../../effects/effect";
import Effects from "./effects";
import type { SaveIn, SaveOut } from "../../save/saveFile";

// bonus: for every level, a share of the class's base wage and that much more yield
export const SENIORITY = {
  hoursPerLevel: 40,
  maxLevel: 5,
  bonus: 0.1,
  promotionCost: { [ResourcesID.beer]: 40 } as ResourceCost,
};

// "years of work": game hours the dwarf spent working in the rock
export default class Seniority extends PragmaComponent {
  private hours = 0;

  public save(out: SaveOut) {
    out.f64(this.hours);
  }

  public load(saved: SaveIn) {
    this.hours = saved.f64();
  }

  public get workedHours() {
    return this.hours;
  }

  public get level() {
    return Math.min(SENIORITY.maxLevel, Math.floor(this.hours / SENIORITY.hoursPerLevel));
  }

  public get isMaxed() {
    return this.level >= SENIORITY.maxLevel;
  }

  public get bonus() {
    return this.level * SENIORITY.bonus;
  }

  public effectsFor(base: MainTraitData): Effect[] {
    if (this.level === 0) return [];
    const wage = Math.round(base.wage * this.bonus * 100) / 100;
    return [add("yield", this.bonus), add("wage", wage)];
  }

  public work(hours: number) {
    const before = this.level;
    this.hours += hours;
    if (this.level !== before) this.effects().changed();
  }

  private effects() {
    const effects = this.getSibling(Effects);
    assert(effects !== undefined, `Seniority needs Effects on actor: ${this.actor.ID.description}`);
    return effects;
  }
}
