import PragmaActor from "@pragma/actor";
import LayeredSprite, { type SpriteLayer } from "../components/common/layeredSprite";
import { RENDER_SHEET, SORT_ORDER } from "../content/render";
import { DWARF_LOOK, DwarfRank, dwarfLook, lookChoices } from "../content/dwarfs";
import { MAIN_TRAITS, type MainTraitsID } from "../content/traits";
import Drinker from "../components/dwarfs/drinker";
import Traits from "../components/dwarfs/traits";
import Ball from "../components/dwarfs/ball";
import Effects from "../components/dwarfs/effects";
import Equipment from "../components/dwarfs/equipment";
import Outfit from "../components/dwarfs/outfit";
import Shift from "../components/dwarfs/shift";
import Lamp from "../components/common/lamp";
import Revealer from "../components/common/revealer";
import Travel from "../components/common/travel";
import Morale from "../components/dwarfs/morale";
import Seniority from "../components/dwarfs/seniority";
import type Buffs from "../systems/dwarfs/buffs";
import type Workforce from "../systems/dwarfs/workforce";
import type GameEvents from "../systems/core/gameEvents";
import { uuidOf, type SaveIn, type SaveOut } from "../save/saveFile";
import { assert } from "@axiom/utils";

export const DWARF = {
  reveal: 20,
  helmetLamp: { x: 16, y: -26, radius: 5.5 },
};

// out of the scene most of the time, so it can't reach the systems itself
export interface DwarfSystems {
  buffs: Buffs;
  workforce: Workforce;
  events: GameEvents;
}

interface DwarfProps extends DwarfSystems {
  uuid?: string;
  mainTrait: MainTraitsID;
  rank: DwarfRank;
  look: SpriteLayer[];
  name: string;
}

export default class Dwarf extends PragmaActor {
  public readonly name: string;
  private readonly look: SpriteLayer[];
  constructor(props: DwarfProps) {
    super(props.uuid);
    this.tags.add(DwarfRank[props.rank]);
    this.name = props.name;
    this.look = props.look;

    this.addComponent(LayeredSprite, {
      zIndex: SORT_ORDER.dwarfs,
      sprite: RENDER_SHEET.dwarfs,
      size: { width: DWARF_LOOK.cell, height: DWARF_LOOK.cell },
      layers: props.look,
      plan: "token",
    });
    this.addComponent(Traits, {
      main: props.mainTrait,
      foreman: props.rank === DwarfRank.foreman,
      traits: [],
      events: props.events,
    });
    this.addComponent(Drinker);
    if (props.rank === DwarfRank.foreman) this.addComponent(Equipment);
    else this.addComponent(Outfit);
    this.addComponent(Effects, { buffs: props.buffs, workforce: props.workforce, events: props.events });
    this.addComponent(Ball, { radius: DWARF_LOOK.cell / 2 });
    this.addComponent(Shift);
    this.addComponent(Lamp, {
      light: MAIN_TRAITS[props.mainTrait].light,
      offset: DWARF.helmetLamp,
      bulb: { radius: DWARF.helmetLamp.radius, zIndex: SORT_ORDER.dwarfs + 0.01 },
    });
    this.addComponent(Revealer, { radius: DWARF.reveal, onStart: false });
    this.addComponent(Travel);
    this.addComponent(Morale);
    this.addComponent(Seniority);
  }

  // who it is, then each part of it; a flight or a ride is in its parts, the station it works at is
  // the roster's
  public save(out: SaveOut) {
    const traits = this.part(Traits);
    out.string(uuidOf(this));
    out.string(this.name);
    out.enumId("mainTraits", traits.main);
    out.bool(traits.foreman);
    out.list(lookChoices(this.look), (choice) => {
      out.u8(choice.variant);
      out.maybe(choice.tint, (tint) => out.u8(tint));
    });
    traits.save(out);
    this.part(Morale).save(out);
    this.part(Seniority).save(out);
    this.part(Drinker).save(out);
    if (traits.foreman) this.part(Equipment).save(out);
    else this.part(Outfit).save(out);
    this.part(Shift).save(out);
    this.part(Ball).save(out);
  }

  public static load(saved: SaveIn, systems: DwarfSystems) {
    const uuid = saved.string();
    const name = saved.string();
    const main = saved.enumId("mainTraits");
    const foreman = saved.bool();
    const choices = saved.readList(() => ({
      variant: saved.u8(),
      tint: saved.maybe(() => saved.u8()),
    }));
    const dwarf = new Dwarf({
      ...systems,
      uuid: uuid,
      name: name,
      mainTrait: main,
      rank: foreman ? DwarfRank.foreman : DwarfRank.worker,
      look: dwarfLook(choices),
    });
    dwarf.part(Traits).load(saved);
    dwarf.part(Morale).load(saved);
    dwarf.part(Seniority).load(saved);
    dwarf.part(Drinker).load(saved);
    if (foreman) dwarf.part(Equipment).load(saved);
    else dwarf.part(Outfit).load(saved);
    dwarf.part(Shift).load(saved);
    dwarf.part(Ball).load(saved);
    return dwarf;
  }

  private part<T extends PragmaComponentClass>(type: T) {
    const component = this.getComponent(type);
    assert(component !== undefined, `Dwarf ${this.name} has no ${type.name}`);
    return component as InstanceType<T>;
  }
}
