import PragmaComponent from "@pragma/component";
import type { Signal } from "@axiom/events";
import { assert } from "@axiom/utils";
import type { MainTraitsID, TraitsID } from "../../content/traits";
import type GameEvents from "../../systems/core/gameEvents";
import Effects from "./effects";
import type { SaveIn, SaveOut } from "../../save/saveFile";

export interface TraitsSignals {
  traitAdded: Signal<TraitsID>;
}

interface TraitsProps {
  main: MainTraitsID;
  foreman: boolean;
  traits: TraitsID[];
  events: GameEvents;
}

export default class Traits extends PragmaComponent {
  public readonly main: MainTraitsID;
  private isForeman: boolean;
  private readonly owned: Set<TraitsID>;
  private readonly hoursLeft = new Map<TraitsID, number>();
  private readonly events: GameEvents;
  constructor(internal: InternalPCProps, props: TraitsProps) {
    super(internal);
    this.main = props.main;
    this.isForeman = props.foreman;
    this.owned = new Set(props.traits);
    this.events = props.events;
  }

  // the rank is the dwarf's, saved with it
  public save(out: SaveOut) {
    out.list(this.owned, (trait) => {
      out.enumId("traits", trait);
      out.optional(this.hoursLeft.get(trait));
    });
  }

  // before the dwarf wakes: its effects are summed only once asked for
  public load(saved: SaveIn) {
    saved.readEach(() => {
      const trait = saved.tryEnumId("traits");
      const hours = saved.optional();
      if (trait === undefined) return;
      this.owned.add(trait);
      if (hours !== undefined) this.hoursLeft.set(trait, hours);
    });
  }

  public get foreman() {
    return this.isForeman;
  }

  public promote() {
    this.isForeman = true;
    this.effects().changed();
  }

  public has(trait: TraitsID) {
    return this.owned.has(trait);
  }

  public add(trait: TraitsID, hours?: number) {
    this.owned.add(trait);
    if (hours === undefined) this.hoursLeft.delete(trait);
    else this.hoursLeft.set(trait, hours);
    this.effects().changed();
    this.events.dwarfs.traitAdded.emit(trait);
  }

  public remove(trait: TraitsID) {
    this.owned.delete(trait);
    this.hoursLeft.delete(trait);
    this.effects().changed();
  }

  public hoursOf(trait: TraitsID) {
    return this.hoursLeft.get(trait);
  }

  public hourPassed() {
    for (const [trait, hours] of this.hoursLeft) {
      if (hours > 1) this.hoursLeft.set(trait, hours - 1);
      else this.remove(trait);
    }
  }

  public get list(): ReadonlySet<TraitsID> {
    return this.owned;
  }

  private effects() {
    const effects = this.getSibling(Effects);
    assert(effects !== undefined, `Traits needs Effects on actor: ${this.actor.ID.description}`);
    return effects;
  }
}
