import type Condition from "../conditions/condition";
import { hasPlan } from "../conditions/hasPlan";
import { BASE_GEAR, BaseGearID } from "./gear";
import { ResourcesID, type ResourceCost } from "./resources";
import type PlayerStats from "../systems/core/playerStats";
import type Workforce from "../systems/dwarfs/workforce";

export enum AghCategoryID {
  roster,
  transport,
  buildings,
}

export interface AghCategoryData {
  title: string;
}

export const AGH_CATEGORIES: Record<AghCategoryID, AghCategoryData> = {
  [AghCategoryID.roster]: { title: "Roster" },
  [AghCategoryID.transport]: { title: "Transport" },
  [AghCategoryID.buildings]: { title: "Buildings" },
};

// Object.keys gives enum numbers as strings
export const AGH_CATEGORY_IDS = Object.keys(AGH_CATEGORIES).map(Number) as AghCategoryID[];

export enum AghUpgradeID {
  miner,
  pyro,
  miningGear,
  railway,
  metalPalisade,
  oneWayPalisade,
}

export interface AghContext {
  playerStats: PlayerStats;
  workforce: Workforce;
}

export interface AghUpgradeLevel {
  title: string;
  description: string;
  cost: ResourceCost;
  apply: (ctx: AghContext) => void;
}

export interface AghUpgradeData {
  category: AghCategoryID;
  requires?: Condition;
  levels: AghUpgradeLevel[];
}

function gearLevel(gear: BaseGearID, level: number, title: string, cost: ResourceCost): AghUpgradeLevel {
  const stats = BASE_GEAR[gear].levels[level - 1].map((effect) => effect.describe()).join(", ");
  return {
    title: title,
    description: `${BASE_GEAR[gear].name} Lv.${level} (${stats})`,
    cost: cost,
    apply: (ctx) => {
      ctx.workforce.setLevel(gear, level);
      ctx.workforce.touch();
    },
  };
}

export const AGH_UPGRADES: Record<AghUpgradeID, AghUpgradeData> = {
  [AghUpgradeID.miner]: {
    category: AghCategoryID.roster,
    levels: [
      {
        title: "Miner",
        description: "Miners start showing up among the tavern's applications.",
        cost: { [ResourcesID.beer]: 15 },
        apply: (ctx) => {
          ctx.playerStats.unlock("miner");
          ctx.workforce.touch();
        },
      },
    ],
  },
  [AghUpgradeID.pyro]: {
    category: AghCategoryID.roster,
    levels: [
      {
        title: "Pyro",
        description: "Pyros start showing up among the tavern's applications.",
        cost: { [ResourcesID.beer]: 25 },
        apply: (ctx) => {
          ctx.playerStats.unlock("pyro");
          ctx.workforce.touch();
        },
      },
    ],
  },
  [AghUpgradeID.miningGear]: {
    category: AghCategoryID.roster,
    levels: [
      gearLevel(BaseGearID.mining, 1, "Mining Gear I", { [ResourcesID.ironBars]: 3, [ResourcesID.coal]: 10 }),
      gearLevel(BaseGearID.mining, 2, "Mining Gear II", { [ResourcesID.ironBars]: 6, [ResourcesID.coal]: 20 }),
      gearLevel(BaseGearID.mining, 3, "Mining Gear III", { [ResourcesID.ironBars]: 10, [ResourcesID.coal]: 30 }),
    ],
  },
  [AghUpgradeID.railway]: {
    category: AghCategoryID.transport,
    levels: [
      {
        title: "Mining Stations",
        description: "Unlocks side mining stations in the Transport build category.",
        cost: { [ResourcesID.stone]: 80, [ResourcesID.ironBars]: 2 },
        apply: (ctx) => ctx.playerStats.unlock("station"),
      },
    ],
  },
  [AghUpgradeID.metalPalisade]: {
    category: AghCategoryID.buildings,
    requires: hasPlan("palisade", "Requires wooden palisade plans"),
    levels: [
      {
        title: "Reinforced Palisade",
        description: "Unlocks the metal palisade (length 6, withstands 500 hits).",
        cost: { [ResourcesID.ironBars]: 2, [ResourcesID.stone]: 20 },
        apply: (ctx) => ctx.playerStats.unlock("metalPalisade"),
      },
    ],
  },
  [AghUpgradeID.oneWayPalisade]: {
    category: AghCategoryID.buildings,
    requires: hasPlan("palisade", "Requires wooden palisade plans"),
    levels: [
      {
        title: "One-Way Palisades",
        description: "Unlocks a one-way version of each palisade: balls pass in the arrow direction and bounce back from the other side.",
        cost: { [ResourcesID.ironBars]: 1, [ResourcesID.stone]: 20 },
        apply: (ctx) => ctx.playerStats.unlock("oneWayPalisade"),
      },
    ],
  },
};

// Object.keys gives enum numbers as strings
export const AGH_UPGRADE_IDS = Object.keys(AGH_UPGRADES).map(Number) as AghUpgradeID[];

export function upgradesIn(category: AghCategoryID) {
  return AGH_UPGRADE_IDS.filter((id) => AGH_UPGRADES[id].category === category);
}
