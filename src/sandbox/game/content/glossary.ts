import { BiomesID } from "./biomes";
import { BlocksID } from "./blocks";
import { t, tList } from "./locales";
import type { EN_GLOSSARY } from "./locales/en/glossary";
import { formatAmount, RESOURCES, ResourcesID } from "./resources";
import { RecipeID, RECIPES } from "./smelter";
import { BuildingsID } from "./structures";
import { MAIN_TRAITS, MainTraitsID, TraitsID } from "./traits";
import { describeResourceDrop } from "../drops/resources";

type GlossaryEntryKey = keyof typeof EN_GLOSSARY.entries;

function classFacts(main: MainTraitsID) {
  const data = MAIN_TRAITS[main];
  return [
    t("glossary", "facts.baseDmg", { value: data.power }),
    t("glossary", "facts.speed", { value: data.speed }),
    t("glossary", "facts.hiring", { value: data.hireCost }),
    t("glossary", "facts.wage", { value: data.wage }),
  ];
}

export type GlossaryCategoryID = "mine" | "crew" | "structures" | "items" | "recipes" | "world";

export type GlossarySubcategoryID =
  | "blocks"
  | "resources"
  | "biomes"
  | "classes"
  | "traits"
  | "buildings"
  | "constructs"
  | "equipment"
  | "smelter"
  | "kingdom"
  | "mission";

export type GlossaryUnlock =
  | { kind: "mine"; block: BlocksID }
  | { kind: "deflect"; block: BlocksID }
  | { kind: "resource"; resource: ResourcesID }
  | { kind: "biome"; biome: BiomesID }
  | { kind: "plan"; plan: string }
  | { kind: "class"; main: MainTraitsID }
  | { kind: "trait"; trait: TraitsID }
  | { kind: "building"; building: BuildingsID };

export interface GlossaryCategoryData {
  id: GlossaryCategoryID;
  title: string;
}

export interface GlossarySubcategoryData {
  id: GlossarySubcategoryID;
  category: GlossaryCategoryID;
  title: string;
}

export interface GlossaryEntryData {
  id: string;
  subcategory: GlossarySubcategoryID;
  title: string;
  lore: string;
  facts?: string[];
  startsUnlocked?: boolean;
  unlock?: GlossaryUnlock;
}

function categoryData(id: GlossaryCategoryID): GlossaryCategoryData {
  return {
    id: id,
    get title() {
      return t("glossary", `categories.${id}`);
    },
  };
}

function subcategoryData(id: GlossarySubcategoryID, category: GlossaryCategoryID): GlossarySubcategoryData {
  return {
    id: id,
    category: category,
    get title() {
      return t("glossary", `subcategories.${id}`);
    },
  };
}

export const GLOSSARY_CATEGORIES: GlossaryCategoryData[] = [
  categoryData("mine"),
  categoryData("crew"),
  categoryData("structures"),
  categoryData("items"),
  categoryData("recipes"),
  categoryData("world"),
];

export const GLOSSARY_SUBCATEGORIES: GlossarySubcategoryData[] = [
  subcategoryData("blocks", "mine"),
  subcategoryData("resources", "mine"),
  subcategoryData("biomes", "mine"),
  subcategoryData("classes", "crew"),
  subcategoryData("traits", "crew"),
  subcategoryData("buildings", "structures"),
  subcategoryData("constructs", "structures"),
  subcategoryData("equipment", "items"),
  subcategoryData("smelter", "recipes"),
  subcategoryData("kingdom", "world"),
  subcategoryData("mission", "world"),
];

function smelterFacts(id: RecipeID) {
  const recipe = RECIPES[id];
  const inputs = Object.entries(recipe.input)
    .filter(([, amount]) => (amount ?? 0) > 0)
    .map(([resource, amount]) => {
      const resourceId = Number(resource) as ResourcesID;
      return `${formatAmount(resourceId, amount!)} ${RESOURCES[resourceId].name}`;
    });
  return [
    t("glossary", "facts.smelterBuilding"),
    t("glossary", "facts.input", { list: inputs.join(" + ") }),
    t("glossary", "facts.time", { hours: recipe.hours }),
    t("glossary", "facts.output", { drop: describeResourceDrop(recipe.output) }),
  ];
}

function entry(
  id: string,
  subcategory: GlossarySubcategoryID,
  key: GlossaryEntryKey,
  options: { facts?: () => string[]; startsUnlocked?: boolean; unlock?: GlossaryUnlock },
): GlossaryEntryData {
  return {
    id: id,
    subcategory: subcategory,
    get title() {
      return t("glossary", `entries.${key}.title`);
    },
    get lore() {
      return t("glossary", `entries.${key}.lore`);
    },
    get facts() {
      return options.facts?.();
    },
    startsUnlocked: options.startsUnlocked,
    unlock: options.unlock,
  };
}

export const GLOSSARY_ENTRIES: GlossaryEntryData[] = [
  entry("block.dirt", "blocks", "dirt", {
    facts: () => tList("glossary", "entries.dirt.facts"),
    unlock: { kind: "mine", block: BlocksID.dirt },
  }),
  entry("block.sandstone", "blocks", "sandstone", {
    facts: () => tList("glossary", "entries.sandstone.facts"),
    unlock: { kind: "mine", block: BlocksID.sandstone },
  }),
  entry("block.stone", "blocks", "stone", {
    facts: () => tList("glossary", "entries.stone.facts"),
    unlock: { kind: "mine", block: BlocksID.stone },
  }),
  entry("block.coal", "blocks", "coal", {
    facts: () => tList("glossary", "entries.coal.facts"),
    unlock: { kind: "mine", block: BlocksID.coal },
  }),
  entry("block.iron", "blocks", "iron", {
    facts: () => tList("glossary", "entries.iron.facts"),
    unlock: { kind: "mine", block: BlocksID.iron },
  }),
  entry("block.obsidian", "blocks", "obsidian", {
    facts: () => tList("glossary", "entries.obsidian.facts"),
    unlock: { kind: "deflect", block: BlocksID.obsidian },
  }),
  entry("resource.stone", "resources", "resStone", {
    facts: () => tList("glossary", "entries.resStone.facts"),
    unlock: { kind: "resource", resource: ResourcesID.stone },
  }),
  entry("resource.coal", "resources", "resCoal", {
    facts: () => tList("glossary", "entries.resCoal.facts"),
    unlock: { kind: "resource", resource: ResourcesID.coal },
  }),
  entry("resource.ironOre", "resources", "resIronOre", {
    facts: () => tList("glossary", "entries.resIronOre.facts"),
    unlock: { kind: "resource", resource: ResourcesID.ironOre },
  }),
  entry("resource.ironBars", "resources", "resIronBars", {
    facts: () => tList("glossary", "entries.resIronBars.facts"),
    unlock: { kind: "resource", resource: ResourcesID.ironBars },
  }),
  entry("biome.overgrown", "biomes", "overgrown", {
    facts: () => tList("glossary", "entries.overgrown.facts"),
    unlock: { kind: "biome", biome: BiomesID.overgrown },
  }),
  entry("biome.frozen", "biomes", "frozen", {
    facts: () => tList("glossary", "entries.frozen.facts"),
    unlock: { kind: "biome", biome: BiomesID.frozen },
  }),
  entry("crew.intern", "classes", "intern", {
    facts: () => classFacts(MainTraitsID.intern),
    startsUnlocked: true,
  }),
  entry("crew.miner", "classes", "miner", {
    facts: () => classFacts(MainTraitsID.miner),
    unlock: { kind: "class", main: MainTraitsID.miner },
  }),
  entry("crew.pyro", "classes", "pyro", {
    facts: () => [...classFacts(MainTraitsID.pyro), t("glossary", "entries.pyro.extraFact")],
    unlock: { kind: "class", main: MainTraitsID.pyro },
  }),
  entry("trait.tired", "traits", "tired", {
    facts: () => tList("glossary", "entries.tired.facts"),
    unlock: { kind: "trait", trait: TraitsID.tired },
  }),
  entry("structure.hq", "buildings", "hq", {
    facts: () => tList("glossary", "entries.hq.facts"),
    startsUnlocked: true,
  }),
  entry("structure.tavern", "buildings", "tavern", {
    facts: () => tList("glossary", "entries.tavern.facts"),
    startsUnlocked: true,
  }),
  entry("structure.palisade", "constructs", "palisade", {
    facts: () => tList("glossary", "entries.palisade.facts"),
    unlock: { kind: "plan", plan: "palisade" },
  }),
  entry("item.flare", "equipment", "flare", {
    facts: () => tList("glossary", "entries.flare.facts"),
    unlock: { kind: "resource", resource: ResourcesID.flare },
  }),
  entry("item.driller", "equipment", "driller", {
    facts: () => tList("glossary", "entries.driller.facts"),
    unlock: { kind: "resource", resource: ResourcesID.driller },
  }),
  entry("item.magicBarrier", "equipment", "magicBarrier", {
    facts: () => tList("glossary", "entries.magicBarrier.facts"),
    unlock: { kind: "resource", resource: ResourcesID.magicBarrier },
  }),
  entry("recipe.ironBars", "smelter", "ironBars", {
    facts: () => smelterFacts(RecipeID.ironBars),
    unlock: { kind: "resource", resource: ResourcesID.ironOre },
  }),
  entry("recipe.concrete", "smelter", "concrete", {
    facts: () => smelterFacts(RecipeID.concrete),
    unlock: { kind: "resource", resource: ResourcesID.stone },
  }),
  entry("world.kingdom", "kingdom", "kingdom", { startsUnlocked: true }),
  entry("world.mission", "mission", "mission", { startsUnlocked: true }),
];

export const GLOSSARY_BY_ID: Record<string, GlossaryEntryData> = Object.fromEntries(
  GLOSSARY_ENTRIES.map((item) => [item.id, item]),
);
