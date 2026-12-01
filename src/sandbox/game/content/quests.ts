import type Condition from "../conditions/condition";
import { hasBuilding } from "../conditions/hasBuilding";
import { hqLevel } from "../conditions/hqLevel";
import { conditionObjective, type ObjectiveDef } from "../quests/objective";
import type { AlarmWhen } from "../systems/core/calendar";
import { ResourcesID, type ResourceCost } from "./resources";
import { BuildingsID } from "./structures";

export type QuestCategoryID = "main" | "contract";

export interface QuestCategoryData {
  readonly id: QuestCategoryID;
  readonly title: string;
  readonly autoPin?: boolean;
}

export const QUEST_CATEGORIES: readonly QuestCategoryData[] = [
  { id: "main", title: "Main", autoPin: true },
  { id: "contract", title: "Contracts" },
];

export interface QuestReward {
  readonly resources?: ResourceCost;
  readonly plans?: readonly string[];
  readonly notes?: readonly string[];
}

export interface QuestConfirm {
  readonly title: string;
  readonly question: string;
  readonly details?: readonly string[];
  readonly yes?: string;
  readonly no?: string;
}

export interface QuestDef {
  readonly id: string;
  readonly category: QuestCategoryID;
  readonly title: string;
  readonly description: string;
  readonly when?: Condition;
  readonly at?: AlarmWhen;
  readonly after?: number;
  readonly autoPin?: boolean;
  readonly silent?: boolean;
  readonly timeLimitHours?: number;
  readonly objectives: readonly ObjectiveDef[];
  readonly rewards?: QuestReward;
  readonly confirm?: QuestConfirm;
}

// the ids go to the save, keep them stable
export enum QuestID {
  phase1Camp = "main:phase1Camp",
}

export const QUESTS: readonly QuestDef[] = [
  {
    id: QuestID.phase1Camp,
    category: "main",
    title: "Establish the Camp",
    description:
      "The Central Committee expects more than a hole in the rock before authorizing a breach through the Great Wall. Build a Smelter to turn raw ore into usable metal, found an AGH Academy to train specialists and advance research, and raise your Headquarters to level 2. Only once this outpost can stand on its own will the deep descent begin.",
    at: { day: 1, hour: 10 },
    autoPin: false,
    silent: true,
    objectives: [
      conditionObjective("Build a Smelter", hasBuilding(BuildingsID.smelter)),
      conditionObjective("Build the AGH Academy", hasBuilding(BuildingsID.agh)),
      conditionObjective("Upgrade Headquarters to level 2", hqLevel(2)),
    ],
    rewards: {
      resources: { [ResourcesID.beer]: 200 },
      notes: ["Unlocks Phase 2 — Deep Mine"],
    },
    confirm: {
      title: "Begin Phase 2 — Deep Mine",
      question:
        "Completing this directive ends Phase 1 and opens the Deep Mine below the Great Wall. Are you sure you want to proceed?",
      details: [
        "Daily Party beer subsidies will end — your outpost will have to fund itself.",
        "Unlocks Phase 2: deeper shaft segments, Crack Launchers, Brewery, and full mine camera.",
      ],
      yes: "Start Phase 2",
      no: "Not yet",
    },
  },
];

export function questCategoryOf(id: QuestCategoryID) {
  return QUEST_CATEGORIES.find((category) => category.id === id) as QuestCategoryData;
}
