import type { BuildTool } from "../build/build";
import {
  buildingTool,
  crackLauncherTool,
  jointTool,
  railTool,
  shaftLauncherTool,
  shaftSegmentTool,
  stationTool,
  structureTool,
} from "../build/blueprints";
import { lockRockTool } from "../build/tools/lockRock";
import type { BuildLayer } from "../build/space";
import { all } from "../conditions/all";
import type Condition from "../conditions/condition";
import { hasPlan } from "../conditions/hasPlan";
import { hqLevel } from "../conditions/hqLevel";
import { phaseAtLeast } from "../conditions/phaseAtLeast";
import { PhaseID } from "./phases";
import { t } from "./locales";
import { ResourcesID, type ResourceCost } from "./resources";
import { BuildingsID, STRUCTURES } from "./structures";

export type { BuildLayer } from "../build/space";

export enum BuildCategoryID {
  shafts,
  buildings,
  transport,
  other,
}

export interface BuildCategoryData {
  title: string;
  layer: BuildLayer;
  requires?: Condition;
}

export const BUILD_CATEGORIES: Record<BuildCategoryID, BuildCategoryData> = {
  [BuildCategoryID.shafts]: {
    get title() {
      return t("content", "buildCategories.shafts");
    },
    layer: "main",
  },
  [BuildCategoryID.buildings]: {
    get title() {
      return t("content", "buildCategories.buildings");
    },
    layer: "main",
  },
  [BuildCategoryID.transport]: {
    get title() {
      return t("content", "buildCategories.transport");
    },
    layer: "main",
  },
  [BuildCategoryID.other]: {
    get title() {
      return t("content", "buildCategories.other");
    },
    layer: "main",
  },
};

export enum BuildElementID {
  shaft20,
  shaft30,
  shaftLauncher,
  crackLauncher,
  tavern,
  brewery,
  smelter,
  market,
  agh,
  station,
  rail,
  shaftJoint,
  palisade,
  oneWayPalisade,
  metalPalisade,
  oneWayMetalPalisade,
  lockRock,
}

export interface BuildElementData {
  category: BuildCategoryID;
  title: string;
  cost: ResourceCost;
  requires?: Condition;
  tool: BuildTool;
}

const COSTS = {
  shaft20: { [ResourcesID.stone]: 200 } as ResourceCost,
  shaft30: { [ResourcesID.stone]: 350 } as ResourceCost,
  shaftLauncher: { [ResourcesID.stone]: 20 } as ResourceCost,
  crackLauncher: { [ResourcesID.stone]: 30 } as ResourceCost,
  tavern: { [ResourcesID.stone]: 50 } as ResourceCost,
  brewery: { [ResourcesID.stone]: 50 } as ResourceCost,
  smelter: { [ResourcesID.stone]: 50 } as ResourceCost,
  market: { [ResourcesID.stone]: 50, [ResourcesID.wood]: 20 } as ResourceCost,
  agh: { [ResourcesID.stone]: 100, [ResourcesID.ironBars]: 5 } as ResourceCost,
  station: { [ResourcesID.stone]: 150 } as ResourceCost,
  rail: { [ResourcesID.stone]: 1 } as ResourceCost,
  shaftJoint: { [ResourcesID.stone]: 20 } as ResourceCost,
  palisade: { [ResourcesID.wood]: 5 } as ResourceCost,
  metalPalisade: { [ResourcesID.ironBars]: 2, [ResourcesID.wood]: 5 } as ResourceCost,
};

const RETURN_COSTS = {
  shaftLauncher: { [ResourcesID.stone]: 10 } as ResourceCost,
  crackLauncher: { [ResourcesID.stone]: 15 } as ResourceCost,
  station: { [ResourcesID.stone]: 75 } as ResourceCost,
  palisade: { [ResourcesID.wood]: 2 } as ResourceCost,
  metalPalisade: { [ResourcesID.wood]: 2 } as ResourceCost,
};

export const BUILD_ELEMENTS: Record<BuildElementID, BuildElementData> = {
  [BuildElementID.shaft20]: {
    category: BuildCategoryID.shafts,
    get title() {
      return t("content", "buildElements.shaft20");
    },
    cost: COSTS.shaft20,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: shaftSegmentTool(20, "Shaft +20", COSTS.shaft20),
  },
  [BuildElementID.shaft30]: {
    category: BuildCategoryID.shafts,
    get title() {
      return t("content", "buildElements.shaft30");
    },
    cost: COSTS.shaft30,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: shaftSegmentTool(30, "Shaft +30", COSTS.shaft30),
  },
  [BuildElementID.shaftLauncher]: {
    category: BuildCategoryID.shafts,
    get title() {
      return t("content", "buildElements.shaftLauncher");
    },
    cost: COSTS.shaftLauncher,
    tool: shaftLauncherTool("Shaft launcher", COSTS.shaftLauncher, RETURN_COSTS.shaftLauncher),
  },
  [BuildElementID.crackLauncher]: {
    category: BuildCategoryID.shafts,
    get title() {
      return t("content", "buildElements.crackLauncher");
    },
    cost: COSTS.crackLauncher,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: crackLauncherTool("Crack launcher", COSTS.crackLauncher, RETURN_COSTS.crackLauncher),
  },
  [BuildElementID.tavern]: {
    category: BuildCategoryID.buildings,
    get title() {
      return t("content", "buildElements.tavern");
    },
    cost: COSTS.tavern,
    requires: hqLevel(1),
    tool: buildingTool(BuildingsID.tavern, "Tavern", COSTS.tavern),
  },
  [BuildElementID.brewery]: {
    category: BuildCategoryID.buildings,
    get title() {
      return t("content", "buildElements.brewery");
    },
    cost: COSTS.brewery,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: buildingTool(BuildingsID.brewery, "Brewery", COSTS.brewery),
  },
  [BuildElementID.smelter]: {
    category: BuildCategoryID.buildings,
    get title() {
      return t("content", "buildElements.smelter");
    },
    cost: COSTS.smelter,
    requires: hqLevel(1),
    tool: buildingTool(BuildingsID.smelter, "Smelter", COSTS.smelter),
  },
  [BuildElementID.market]: {
    category: BuildCategoryID.buildings,
    get title() {
      return t("content", "buildElements.market");
    },
    cost: COSTS.market,
    requires: hqLevel(2),
    tool: buildingTool(BuildingsID.market, "Market", COSTS.market),
  },
  [BuildElementID.agh]: {
    category: BuildCategoryID.buildings,
    get title() {
      return t("content", "buildElements.agh");
    },
    cost: COSTS.agh,
    requires: hqLevel(1),
    tool: buildingTool(BuildingsID.agh, "AGH", COSTS.agh),
  },
  [BuildElementID.station]: {
    category: BuildCategoryID.transport,
    get title() {
      return t("content", "buildElements.station");
    },
    cost: COSTS.station,
    requires: hasPlan("station", () => t("content", "requirements.stationPlan")),
    tool: stationTool("Station", COSTS.station, RETURN_COSTS.station),
  },
  [BuildElementID.rail]: {
    category: BuildCategoryID.transport,
    get title() {
      return t("content", "buildElements.rail");
    },
    cost: COSTS.rail,
    tool: railTool(COSTS.rail),
  },
  [BuildElementID.shaftJoint]: {
    category: BuildCategoryID.transport,
    get title() {
      return t("content", "buildElements.shaftJoint");
    },
    cost: COSTS.shaftJoint,
    tool: jointTool("Shaft joint", COSTS.shaftJoint),
  },
  [BuildElementID.palisade]: {
    category: BuildCategoryID.other,
    get title() {
      return t("content", "buildElements.palisade");
    },
    cost: COSTS.palisade,
    requires: hasPlan("palisade", () => t("content", "requirements.palisadePlan")),
    tool: structureTool({
      element: BuildElementID.palisade,
      name: "Palisade",
      cost: COSTS.palisade,
      size: STRUCTURES.palisade.size,
      rotatable: true,
      snap: false,
      solid: true,
      allowRails: true,
      hp: STRUCTURES.palisade.hp,
      returnCost: RETURN_COSTS.palisade,
      look: STRUCTURES.palisade.look,
    }),
  },
  [BuildElementID.oneWayPalisade]: {
    category: BuildCategoryID.other,
    get title() {
      return t("content", "buildElements.oneWayPalisade");
    },
    cost: COSTS.palisade,
    requires: all(
      hasPlan("palisade", () => t("content", "requirements.palisadePlan")),
      hasPlan("oneWayPalisade", () => t("content", "requirements.oneWayPalisadePlan")),
    ),
    tool: structureTool({
      element: BuildElementID.oneWayPalisade,
      name: "One-way palisade",
      cost: COSTS.palisade,
      size: STRUCTURES.palisade.size,
      rotatable: true,
      snap: false,
      solid: true,
      oneWay: true,
      allowRails: true,
      hp: STRUCTURES.palisade.hp,
      returnCost: RETURN_COSTS.palisade,
      look: STRUCTURES.palisade.look,
    }),
  },
  [BuildElementID.metalPalisade]: {
    category: BuildCategoryID.other,
    get title() {
      return t("content", "buildElements.metalPalisade");
    },
    cost: COSTS.metalPalisade,
    requires: hasPlan("metalPalisade", () => t("content", "requirements.metalPalisadePlan")),
    tool: structureTool({
      element: BuildElementID.metalPalisade,
      name: "Metal palisade",
      cost: COSTS.metalPalisade,
      size: STRUCTURES.metalPalisade.size,
      rotatable: true,
      snap: false,
      solid: true,
      allowRails: true,
      hp: STRUCTURES.metalPalisade.hp,
      returnCost: RETURN_COSTS.metalPalisade,
      look: STRUCTURES.metalPalisade.look,
    }),
  },
  [BuildElementID.oneWayMetalPalisade]: {
    category: BuildCategoryID.other,
    get title() {
      return t("content", "buildElements.oneWayMetalPalisade");
    },
    cost: COSTS.metalPalisade,
    requires: all(
      hasPlan("metalPalisade", () => t("content", "requirements.metalPalisadePlan")),
      hasPlan("oneWayPalisade", () => t("content", "requirements.oneWayPalisadePlan")),
    ),
    tool: structureTool({
      element: BuildElementID.oneWayMetalPalisade,
      name: "One-way metal palisade",
      cost: COSTS.metalPalisade,
      size: STRUCTURES.metalPalisade.size,
      rotatable: true,
      snap: false,
      solid: true,
      oneWay: true,
      allowRails: true,
      hp: STRUCTURES.metalPalisade.hp,
      returnCost: RETURN_COSTS.metalPalisade,
      look: STRUCTURES.metalPalisade.look,
    }),
  },
  [BuildElementID.lockRock]: {
    category: BuildCategoryID.other,
    get title() {
      return t("content", "buildElements.lockRock");
    },
    cost: {},
    tool: lockRockTool(),
  },
};

// Object.keys gives enum numbers as strings
export function categoriesOf(layer: BuildLayer) {
  const ids = Object.keys(BUILD_CATEGORIES).map(Number) as BuildCategoryID[];
  return ids.filter((id) => BUILD_CATEGORIES[id].layer === layer);
}

export function elementsOf(category: BuildCategoryID) {
  const ids = Object.keys(BUILD_ELEMENTS).map(Number) as BuildElementID[];
  return ids.filter((id) => BUILD_ELEMENTS[id].category === category);
}
