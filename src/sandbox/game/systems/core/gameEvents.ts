import PragmaSystem from "@pragma/system";
import { Signal } from "@axiom/events";
import type { TerrainSignals } from "../world/terrain";
import type { CalendarSignals } from "./calendar";
import type { ResourcesSignals } from "../../components/common/storage";
import type { BiomesSignals } from "../world/biomes";
import type { ShiftSignals } from "../../components/dwarfs/shift";
import type { EffectsSignals } from "../../components/dwarfs/effects";
import type { TraitsSignals } from "../../components/dwarfs/traits";
import type { RosterSignals } from "../dwarfs/roster";
import type { RailsSignals } from "../mine/rails";
import type { ShaftSignals } from "../../components/mine/shaftDigging";
import type { TavernSignals } from "../../components/buildings/tavern";
import type { HeadquartersSignals } from "../../components/buildings/headquarters";
import type { InboxSignals } from "../ui/inbox";
import type { PlayerSignals } from "./playerStats";
import type { BuildingsSignals } from "../mine/buildings";
import type { PhasesSignals } from "./phases";
import type { QuestsSignals } from "./quests";
import type { BallsSignals } from "../world/ballPhysics";
import type { SmelterSignals } from "../../components/buildings/smelter";
import type { AghSignals } from "../../components/buildings/agh";
import type { StorySignals } from "./storyEvents";

// only the owner of a group emits on it, everyone else just connects
export default class GameEvents extends PragmaSystem {
  public readonly terrain: TerrainSignals = {
    damaged: new Signal(),
    mined: new Signal(),
    deflected: new Signal(),
    changed: new Signal(),
  };
  public readonly calendar: CalendarSignals = {
    hourStarted: new Signal(),
    dayStarted: new Signal(),
    weekStarted: new Signal(),
  };
  public readonly resources: ResourcesSignals = {
    changed: new Signal(),
  };
  public readonly biomes: BiomesSignals = {
    ballEntered: new Signal(),
    discovered: new Signal(),
    cameraEntered: new Signal(),
  };
  public readonly shaft: ShaftSignals = {
    deepened: new Signal(),
  };
  public readonly rails: RailsSignals = {
    changed: new Signal(),
  };
  public readonly dwarfs: ShiftSignals & EffectsSignals & TraitsSignals & RosterSignals = {
    shiftEnded: new Signal(),
    statsChanged: new Signal(),
    traitAdded: new Signal(),
    enlisted: new Signal(),
    dismissed: new Signal(),
    wagesPaid: new Signal(),
    promoted: new Signal(),
  };
  public readonly tavern: TavernSignals = {
    arrived: new Signal(),
  };
  public readonly headquarters: HeadquartersSignals = {
    upgraded: new Signal(),
    shipped: new Signal(),
    shipmentSet: new Signal(), // telemetry: shipment settings
  };
  public readonly inbox: InboxSignals = {
    push: new Signal(),
  };
  public readonly player: PlayerSignals = {
    unlocked: new Signal(),
  };
  public readonly buildings: BuildingsSignals = {
    changed: new Signal(),
    built: new Signal(),
  };
  public readonly phase: PhasesSignals = {
    changed: new Signal(),
  };
  public readonly story: StorySignals = {
    ended: new Signal(),
  };
  public readonly quests: QuestsSignals = {
    activated: new Signal(),
    ready: new Signal(),
    completed: new Signal(),
    failed: new Signal(),
    changed: new Signal(),
  };
  // telemetry: balls, smelter and agh exist for the session recording
  public readonly balls: BallsSignals = {
    launched: new Signal(),
    landed: new Signal(),
    bodyHit: new Signal(),
  };
  public readonly smelter: SmelterSignals = {
    ordered: new Signal(),
    cancelled: new Signal(),
  };
  public readonly agh: AghSignals = {
    researched: new Signal(),
  };
}
