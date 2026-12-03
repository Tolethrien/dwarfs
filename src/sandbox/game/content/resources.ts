import RESOURCE_SHEET from "@sandbox/assets/icons/resources.json";

export enum ResourcesID {
  beer,
  stone,
  ironOre,
  coal,
  boneMeal,
  ironBars,
  concrete,
  wood,
  flare,
  driller,
  magicBarrier,
}

export enum ResourceCategory {
  materials,
  raw,
  consumables,
}

export const RESOURCE_CATEGORIES: Record<ResourceCategory, string> = {
  [ResourceCategory.materials]: "Materials",
  [ResourceCategory.raw]: "Raw",
  [ResourceCategory.consumables]: "Consumables",
};

export type ResourceCost = Partial<Record<ResourcesID, number>>;

export interface ResourceData {
  name: string;
  unit: string;
  icon: Crop;
  category?: ResourceCategory;
}

export const RESOURCES: Record<ResourcesID, ResourceData> = {
  [ResourcesID.beer]: { name: "Beer", unit: "L", icon: RESOURCE_SHEET.frames.beer.crop },
  [ResourcesID.stone]: { name: "Stone", unit: "kg", icon: RESOURCE_SHEET.frames.stone.crop, category: ResourceCategory.raw },
  [ResourcesID.ironOre]: { name: "Iron ore", unit: "kg", icon: RESOURCE_SHEET.frames.iron.crop, category: ResourceCategory.raw },
  [ResourcesID.coal]: { name: "Coal", unit: "kg", icon: RESOURCE_SHEET.frames.coal.crop, category: ResourceCategory.materials },
  [ResourcesID.boneMeal]: { name: "Bone meal", unit: "kg", icon: RESOURCE_SHEET.frames.bones.crop, category: ResourceCategory.materials },
  [ResourcesID.ironBars]: { name: "Iron bars", unit: "kg", icon: RESOURCE_SHEET.frames.iron.crop, category: ResourceCategory.materials },
  [ResourcesID.concrete]: { name: "Concrete", unit: "kg", icon: RESOURCE_SHEET.frames.stone.crop, category: ResourceCategory.materials },
  [ResourcesID.wood]: { name: "Wood", unit: "kg", icon: RESOURCE_SHEET.frames.wood.crop, category: ResourceCategory.materials },
  [ResourcesID.flare]: { name: "Flare", unit: "", icon: RESOURCE_SHEET.frames.mixed.crop, category: ResourceCategory.consumables },
  [ResourcesID.driller]: { name: "Driller", unit: "", icon: RESOURCE_SHEET.frames.iron.crop, category: ResourceCategory.consumables },
  [ResourcesID.magicBarrier]: { name: "Magic barrier", unit: "", icon: RESOURCE_SHEET.frames.sapphire.crop, category: ResourceCategory.consumables },
};

// Object.keys gives enum numbers as strings
export const RESOURCE_IDS = Object.keys(RESOURCES).map(Number) as ResourcesID[];

// telemetry: why the camp's store changed, for the session recording's flows; decision: the
// player chose it then and there, the rest happens on its own
export enum FlowID {
  mined,
  subsidy,
  stoneShipment,
  marketSell,
  marketBuy,
  hire,
  wage,
  research,
  promotion,
  bailout,
  build,
  hqUpgrade,
  hqReward,
  smelterLoad,
  smelterOutput,
  smelterFuel,
  smelterRefund,
  questDelivery,
  questReward,
  story,
  intro,
  itemUse,
  debug,
}

export const FLOWS: Record<FlowID, { decision: boolean }> = {
  [FlowID.mined]: { decision: false },
  [FlowID.subsidy]: { decision: false },
  [FlowID.stoneShipment]: { decision: false },
  [FlowID.marketSell]: { decision: true },
  [FlowID.marketBuy]: { decision: true },
  [FlowID.hire]: { decision: true },
  [FlowID.wage]: { decision: false },
  [FlowID.research]: { decision: true },
  [FlowID.promotion]: { decision: true },
  [FlowID.bailout]: { decision: false },
  [FlowID.build]: { decision: true },
  [FlowID.hqUpgrade]: { decision: true },
  [FlowID.hqReward]: { decision: false },
  [FlowID.smelterLoad]: { decision: false },
  [FlowID.smelterOutput]: { decision: false },
  [FlowID.smelterFuel]: { decision: false },
  [FlowID.smelterRefund]: { decision: false },
  [FlowID.questDelivery]: { decision: true },
  [FlowID.questReward]: { decision: false },
  [FlowID.story]: { decision: false },
  [FlowID.intro]: { decision: false },
  [FlowID.itemUse]: { decision: true },
  [FlowID.debug]: { decision: false },
};

// one decimal at most, none for a whole amount: 100 L, 21.6 L
export function formatAmount(id: ResourcesID, amount: number) {
  const value = Math.round(amount * 10) / 10;
  const unit = RESOURCES[id].unit;
  return unit ? `${value} ${unit}` : `${value}`;
}

export function formatShortAmount(amount: number) {
  if (amount >= 1000) return `${Math.round(amount / 100) / 10}k`;
  if (amount >= 100) return `${Math.round(amount)}`;
  return `${Math.round(amount * 10) / 10}`;
}

export function formatMissing(lacking: [ResourcesID, number][]) {
  return lacking.map(([id, amount]) => `${formatAmount(id, amount)} ${RESOURCES[id].name.toLowerCase()}`).join(", ");
}

export function formatCost(cost: ResourceCost) {
  const entries: [ResourcesID, number][] = [];
  for (const [key, amount] of Object.entries(cost)) {
    if (amount !== undefined && amount > 0) entries.push([Number(key) as ResourcesID, amount]);
  }
  return formatMissing(entries);
}
