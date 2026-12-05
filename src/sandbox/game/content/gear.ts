import type Effect from "../effects/effect";
import { add } from "../effects/add";
import { t } from "./locales";

export enum GearSlot {
  helmet,
  gloves,
  tool,
  armor,
}

export const GEAR_SLOT_NAMES: Record<GearSlot, string> = {
  get [GearSlot.helmet]() {
    return t("content", "gearSlots.helmet");
  },
  get [GearSlot.gloves]() {
    return t("content", "gearSlots.gloves");
  },
  get [GearSlot.tool]() {
    return t("content", "gearSlots.tool");
  },
  get [GearSlot.armor]() {
    return t("content", "gearSlots.armor");
  },
};

// Object.keys gives enum numbers as strings
export const GEAR_SLOTS = Object.keys(GEAR_SLOT_NAMES).map(
  Number,
) as GearSlot[];

export enum BaseGearID {
  deep,
  universal,
  scout,
  mining,
}

// worn by every dwarf that is no foreman, as one piece; levels[0] is level 1, level 0 is locked
export interface BaseGearData {
  name: string;
  description: string;
  levels: Effect[][];
}

function stats(power: number, speed: number) {
  const effects: Effect[] = [];
  if (power !== 0) effects.push(add("power", power));
  if (speed !== 0) effects.push(add("speed", speed));
  return effects;
}

export const BASE_GEAR: Record<BaseGearID, BaseGearData> = {
  [BaseGearID.deep]: {
    get name() {
      return t("content", "baseGear.deep.name");
    },
    get description() {
      return t("content", "baseGear.deep.description");
    },
    levels: [stats(5, -2)],
  },
  [BaseGearID.universal]: {
    get name() {
      return t("content", "baseGear.universal.name");
    },
    get description() {
      return t("content", "baseGear.universal.description");
    },
    levels: [stats(0.5, 0.5), stats(1, 1)],
  },
  [BaseGearID.scout]: {
    get name() {
      return t("content", "baseGear.scout.name");
    },
    get description() {
      return t("content", "baseGear.scout.description");
    },
    levels: [stats(-1, 1), stats(-2, 2), stats(-2, 3)],
  },
  [BaseGearID.mining]: {
    get name() {
      return t("content", "baseGear.mining.name");
    },
    get description() {
      return t("content", "baseGear.mining.description");
    },
    levels: [stats(1, -1), stats(2, -2), stats(4, -2)],
  },
};

export enum Rarity {
  common,
  uncommon,
  rare,
  epic,
  legendary,
}

export const RARITIES: Record<Rarity, { name: string; letter: string; color: RGBA }> = {
  [Rarity.common]: {
    get name() {
      return t("content", "rarities.common");
    },
    letter: "C",
    color: [200, 200, 200, 255],
  },
  [Rarity.uncommon]: {
    get name() {
      return t("content", "rarities.uncommon");
    },
    letter: "U",
    color: [90, 200, 90, 255],
  },
  [Rarity.rare]: {
    get name() {
      return t("content", "rarities.rare");
    },
    letter: "R",
    color: [80, 140, 240, 255],
  },
  [Rarity.epic]: {
    get name() {
      return t("content", "rarities.epic");
    },
    letter: "E",
    color: [180, 90, 230, 255],
  },
  [Rarity.legendary]: {
    get name() {
      return t("content", "rarities.legendary");
    },
    letter: "L",
    color: [245, 150, 40, 255],
  },
};

export enum ItemID {}

export interface ItemData {
  name: string;
  description: string;
  slot: GearSlot;
  rarity: Rarity;
  effects: Effect[];
}

export const ITEMS: Record<ItemID, ItemData> = {};
