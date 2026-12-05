import type Condition from "../conditions/condition";
import { hasPlan } from "../conditions/hasPlan";
import { BASE_GEAR, BaseGearID } from "./gear";
import { t } from "./locales";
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
  [AghCategoryID.roster]: {
    get title() {
      return t("content", "aghCategories.roster");
    },
  },
  [AghCategoryID.transport]: {
    get title() {
      return t("content", "aghCategories.transport");
    },
  },
  [AghCategoryID.buildings]: {
    get title() {
      return t("content", "aghCategories.buildings");
    },
  },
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

function gearLevel(
  gear: BaseGearID,
  level: number,
  titleKey: "aghUpgrades.miningGear1" | "aghUpgrades.miningGear2" | "aghUpgrades.miningGear3",
  cost: ResourceCost,
): AghUpgradeLevel {
  return {
    get title() {
      return t("content", titleKey);
    },
    get description() {
      const stats = BASE_GEAR[gear].levels[level - 1].map((effect) => effect.describe()).join(", ");
      return t("content", "aghUpgrades.gearLevelDesc", { name: BASE_GEAR[gear].name, level: level, stats: stats });
    },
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
        get title() {
          return t("content", "aghUpgrades.miner.title");
        },
        get description() {
          return t("content", "aghUpgrades.miner.description");
        },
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
        get title() {
          return t("content", "aghUpgrades.pyro.title");
        },
        get description() {
          return t("content", "aghUpgrades.pyro.description");
        },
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
      gearLevel(BaseGearID.mining, 1, "aghUpgrades.miningGear1", { [ResourcesID.ironBars]: 3, [ResourcesID.coal]: 10 }),
      gearLevel(BaseGearID.mining, 2, "aghUpgrades.miningGear2", { [ResourcesID.ironBars]: 6, [ResourcesID.coal]: 20 }),
      gearLevel(BaseGearID.mining, 3, "aghUpgrades.miningGear3", { [ResourcesID.ironBars]: 10, [ResourcesID.coal]: 30 }),
    ],
  },
  [AghUpgradeID.railway]: {
    category: AghCategoryID.transport,
    levels: [
      {
        get title() {
          return t("content", "aghUpgrades.railway.title");
        },
        get description() {
          return t("content", "aghUpgrades.railway.description");
        },
        cost: { [ResourcesID.stone]: 80, [ResourcesID.ironBars]: 2 },
        apply: (ctx) => ctx.playerStats.unlock("station"),
      },
    ],
  },
  [AghUpgradeID.metalPalisade]: {
    category: AghCategoryID.buildings,
    requires: hasPlan("palisade", () => t("content", "requirements.woodenPalisadePlans")),
    levels: [
      {
        get title() {
          return t("content", "aghUpgrades.metalPalisade.title");
        },
        get description() {
          return t("content", "aghUpgrades.metalPalisade.description");
        },
        cost: { [ResourcesID.ironBars]: 2, [ResourcesID.stone]: 20 },
        apply: (ctx) => ctx.playerStats.unlock("metalPalisade"),
      },
    ],
  },
  [AghUpgradeID.oneWayPalisade]: {
    category: AghCategoryID.buildings,
    requires: hasPlan("palisade", () => t("content", "requirements.woodenPalisadePlans")),
    levels: [
      {
        get title() {
          return t("content", "aghUpgrades.oneWayPalisade.title");
        },
        get description() {
          return t("content", "aghUpgrades.oneWayPalisade.description");
        },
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
