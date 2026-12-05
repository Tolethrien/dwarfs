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
  [BuildCategoryID.shafts]: { title: "Shafts", layer: "main" },
  [BuildCategoryID.buildings]: { title: "Buildings", layer: "main" },
  [BuildCategoryID.transport]: { title: "Transport", layer: "main" },
  [BuildCategoryID.other]: { title: "Other", layer: "main" },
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
    title: "Shaft +20",
    cost: COSTS.shaft20,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: shaftSegmentTool(20, "Shaft +20", COSTS.shaft20),
  },
  [BuildElementID.shaft30]: {
    category: BuildCategoryID.shafts,
    title: "Shaft +30",
    cost: COSTS.shaft30,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: shaftSegmentTool(30, "Shaft +30", COSTS.shaft30),
  },
  [BuildElementID.shaftLauncher]: {
    category: BuildCategoryID.shafts,
    title: "Shaft launcher",
    cost: COSTS.shaftLauncher,
    tool: shaftLauncherTool("Shaft launcher", COSTS.shaftLauncher, RETURN_COSTS.shaftLauncher),
  },
  [BuildElementID.crackLauncher]: {
    category: BuildCategoryID.shafts,
    title: "Crack launcher",
    cost: COSTS.crackLauncher,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: crackLauncherTool("Crack launcher", COSTS.crackLauncher, RETURN_COSTS.crackLauncher),
  },
  [BuildElementID.tavern]: {
    category: BuildCategoryID.buildings,
    title: "Tavern",
    cost: COSTS.tavern,
    requires: hqLevel(1),
    tool: buildingTool(BuildingsID.tavern, "Tavern", COSTS.tavern),
  },
  [BuildElementID.brewery]: {
    category: BuildCategoryID.buildings,
    title: "Brewery",
    cost: COSTS.brewery,
    requires: phaseAtLeast(PhaseID.phase2),
    tool: buildingTool(BuildingsID.brewery, "Brewery", COSTS.brewery),
  },
  [BuildElementID.smelter]: {
    category: BuildCategoryID.buildings,
    title: "Smelter",
    cost: COSTS.smelter,
    requires: hqLevel(1),
    tool: buildingTool(BuildingsID.smelter, "Smelter", COSTS.smelter),
  },
  [BuildElementID.market]: {
    category: BuildCategoryID.buildings,
    title: "Market",
    cost: COSTS.market,
    requires: hqLevel(2),
    tool: buildingTool(BuildingsID.market, "Market", COSTS.market),
  },
  [BuildElementID.agh]: {
    category: BuildCategoryID.buildings,
    title: "AGH",
    cost: COSTS.agh,
    requires: hqLevel(1),
    tool: buildingTool(BuildingsID.agh, "AGH", COSTS.agh),
  },
  [BuildElementID.station]: {
    category: BuildCategoryID.transport,
    title: "Station",
    cost: COSTS.station,
    requires: hasPlan("station", "Research Mining Stations in AGH"),
    tool: stationTool("Station", COSTS.station, RETURN_COSTS.station),
  },
  [BuildElementID.rail]: {
    category: BuildCategoryID.transport,
    title: "Rail",
    cost: COSTS.rail,
    tool: railTool(COSTS.rail),
  },
  [BuildElementID.shaftJoint]: {
    category: BuildCategoryID.transport,
    title: "Shaft joint",
    cost: COSTS.shaftJoint,
    tool: jointTool("Shaft joint", COSTS.shaftJoint),
  },
  [BuildElementID.palisade]: {
    category: BuildCategoryID.other,
    title: "Palisade",
    cost: COSTS.palisade,
    requires: hasPlan("palisade", "Needs palisade plans from the Party"),
    tool: structureTool({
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
    title: "One-way palisade",
    cost: COSTS.palisade,
    requires: all(
      hasPlan("palisade", "Needs palisade plans from the Party"),
      hasPlan("oneWayPalisade", "Research One-Way Palisades in AGH"),
    ),
    tool: structureTool({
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
    title: "Metal palisade",
    cost: COSTS.metalPalisade,
    requires: hasPlan("metalPalisade", "Research Reinforced Palisade in AGH"),
    tool: structureTool({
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
    title: "One-way metal palisade",
    cost: COSTS.metalPalisade,
    requires: all(
      hasPlan("metalPalisade", "Research Reinforced Palisade in AGH"),
      hasPlan("oneWayPalisade", "Research One-Way Palisades in AGH"),
    ),
    tool: structureTool({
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
    title: "Lock rock",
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
