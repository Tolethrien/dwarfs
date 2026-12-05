import type Effect from "../effects/effect";
import { pierce } from "../effects/pierce";
import { splash } from "../effects/splash";
import { LightsID } from "./lights";
import { t } from "./locales";

export enum MainTraitsID {
  intern,
  miner,
  pyro,
}

export interface TraitData {
  name: string;
  description: string;
  effects: Effect[];
}

export interface MainTraitData extends TraitData {
  // in BALL.pixelsPerSpeed
  speed: number;
  power: number;
  wage: number;
  hireCost: number;
  applicationHours: [number, number];
  canBeForeman: boolean;
  light: LightsID;
  // shows up among the tavern's applications only once the player has this plan
  plan?: string;
}

export const MAIN_TRAITS: Record<MainTraitsID, MainTraitData> = {
  [MainTraitsID.intern]: {
    get name() {
      return t("content", "mainTraits.intern.name");
    },
    get description() {
      return t("content", "mainTraits.intern.description");
    },
    effects: [],
    speed: 3,
    power: 3,
    wage: 1,
    hireCost: 2,
    applicationHours: [24, 48],
    canBeForeman: false,
    light: LightsID.helmet,
  },
  [MainTraitsID.miner]: {
    get name() {
      return t("content", "mainTraits.miner.name");
    },
    get description() {
      return t("content", "mainTraits.miner.description");
    },
    effects: [],
    speed: 3,
    power: 4,
    wage: 2.5,
    hireCost: 6,
    applicationHours: [48, 72],
    canBeForeman: true,
    light: LightsID.helmetCone,
    plan: "miner",
  },
  [MainTraitsID.pyro]: {
    get name() {
      return t("content", "mainTraits.pyro.name");
    },
    get description() {
      return t("content", "mainTraits.pyro.description");
    },
    effects: [splash({ radius: 1, damage: 3 })],
    speed: 3,
    power: 3,
    wage: 4,
    hireCost: 10,
    applicationHours: [48, 72],
    canBeForeman: true,
    light: LightsID.helmet,
    plan: "pyro",
  },
};

// Object.keys gives enum numbers as strings
export const MAIN_TRAIT_IDS = Object.keys(MAIN_TRAITS).map(Number) as MainTraitsID[];

export const FOREMAN_TRAIT: TraitData = {
  get name() {
    return t("content", "foreman.name");
  },
  get description() {
    return t("content", "foreman.description");
  },
  effects: [pierce({ untilSpeed: 1.05, overSpeedPower: 0.3 })],
};

// the ids go to the save, keep them stable
export enum TraitsID {
  tired,
}

export const TRAITS: Record<TraitsID, TraitData> = {
  [TraitsID.tired]: {
    get name() {
      return t("content", "traits.tired.name");
    },
    get description() {
      return t("content", "traits.tired.description");
    },
    effects: [],
  },
};

export enum WorkerTraitID {}

export const WORKER_TRAITS: Record<WorkerTraitID, TraitData> = {};

// Object.keys gives enum numbers as strings
export const WORKER_IDS = Object.keys(WORKER_TRAITS).map(Number) as WorkerTraitID[];
