import type Condition from "../conditions/condition";
import { hasBuilding } from "../conditions/hasBuilding";
import { hqLevel } from "../conditions/hqLevel";
import { conditionObjective, type ObjectiveDef } from "../quests/objective";
import type { AlarmWhen } from "../systems/core/calendar";
import { t, tList } from "./locales";
import { ResourcesID, type ResourceCost } from "./resources";
import { BuildingsID } from "./structures";

export type QuestCategoryID = "main" | "contract";

export interface QuestCategoryData {
  readonly id: QuestCategoryID;
  readonly title: string;
  readonly autoPin?: boolean;
}

export const QUEST_CATEGORIES: readonly QuestCategoryData[] = [
  {
    id: "main",
    get title() {
      return t("quests", "categories.main");
    },
    autoPin: true,
  },
  {
    id: "contract",
    get title() {
      return t("quests", "categories.contract");
    },
  },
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
    get title() {
      return t("quests", "phase1Camp.title");
    },
    get description() {
      return t("quests", "phase1Camp.description");
    },
    at: { day: 1, hour: 10 },
    autoPin: false,
    silent: true,
    objectives: [
      conditionObjective(() => t("quests", "phase1Camp.objectives.smelter"), hasBuilding(BuildingsID.smelter)),
      conditionObjective(() => t("quests", "phase1Camp.objectives.agh"), hasBuilding(BuildingsID.agh)),
      conditionObjective(() => t("quests", "phase1Camp.objectives.hq2"), hqLevel(2)),
    ],
    rewards: {
      resources: { [ResourcesID.beer]: 20 },
      get notes() {
        return [t("quests", "phase1Camp.rewardNote")];
      },
    },
    confirm: {
      get title() {
        return t("quests", "phase1Camp.confirm.title");
      },
      get question() {
        return t("quests", "phase1Camp.confirm.question");
      },
      get details() {
        return tList("quests", "phase1Camp.confirm.details");
      },
      get yes() {
        return t("quests", "phase1Camp.confirm.yes");
      },
      get no() {
        return t("quests", "phase1Camp.confirm.no");
      },
    },
  },
];

export function questCategoryOf(id: QuestCategoryID) {
  return QUEST_CATEGORIES.find((category) => category.id === id) as QuestCategoryData;
}
