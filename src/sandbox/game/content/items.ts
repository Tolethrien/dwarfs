import AxiomMath from "@axiom/math";
import { BlocksID } from "./blocks";
import { LightsID } from "./lights";
import { ResourcesID } from "./resources";

export type LaunchItemID = ResourcesID.flare | ResourcesID.driller | ResourcesID.magicBarrier;

export interface FlareItemData {
  readonly kind: "flare";
  readonly fromLauncher: boolean;
  readonly speed: { readonly min: number; readonly max: number };
  readonly gravity: number;
  readonly duration: number;
  readonly stickDuration: number;
  readonly fadeDuration: number;
  readonly revealRadius: number;
  readonly light: LightsID;
  readonly stopsOn: readonly BlocksID[];
}

export interface DrillerItemData {
  readonly kind: "driller";
  readonly fromLauncher: boolean;
  readonly speed: number;
  readonly duration: number;
  readonly carveRadius: number;
  readonly stopRadius: number;
  readonly revealRadius: number;
  readonly light: LightsID;
}

export interface MagicBarrierItemData {
  readonly kind: "magicBarrier";
  readonly fromLauncher: boolean;
  readonly speed: { readonly min: number; readonly max: number };
  readonly turnRate: number;
  readonly duration: number;
  readonly warningSeconds: number;
  readonly hitRadius: number;
  readonly revealRadius: number;
  readonly light: LightsID;
  readonly barrierRadius: number;
  readonly barrierHours: number;
}

export type LaunchItemData = FlareItemData | DrillerItemData | MagicBarrierItemData;

export const LAUNCH_ITEMS: Record<LaunchItemID, LaunchItemData> = {
  [ResourcesID.flare]: {
    kind: "flare",
    fromLauncher: false,
    speed: { min: 1300, max: 3400 },
    gravity: 600,
    duration: 7,
    stickDuration: 2.0,
    fadeDuration: 0.8,
    revealRadius: 6.5,
    light: LightsID.flare,
    stopsOn: [
      BlocksID.obsidian,
      BlocksID.reinforcedObsidian,
      BlocksID.crackedObsidian,
      BlocksID.void,
    ],
  },
  [ResourcesID.driller]: {
    kind: "driller",
    fromLauncher: true,
    speed: 860,
    duration: 6.75,
    carveRadius: 0.85,
    stopRadius: 0.35,
    revealRadius: 4.5,
    light: LightsID.driller,
  },
  [ResourcesID.magicBarrier]: {
    kind: "magicBarrier",
    fromLauncher: false,
    speed: { min: 630, max: 2400 },
    turnRate: AxiomMath.degToRad(190),
    duration: 6,
    warningSeconds: 2,
    hitRadius: 0.25,
    revealRadius: 5,
    light: LightsID.pilot,
    barrierRadius: 8,
    barrierHours: 6,
  },
};

export const LAUNCH_ITEM_IDS = Object.keys(LAUNCH_ITEMS).map(Number) as LaunchItemID[];
