import type Condition from "../conditions/condition";
import { questCompleted } from "../conditions/questCompleted";
import type { CameraZone } from "../systems/core/director";
import { t } from "./locales";
import { QuestID } from "./quests";

// the ids go to the save, keep them stable
export enum PhaseID {
  phase1,
  phase2,
}

export interface PhaseData {
  readonly name: string;
  readonly cameraZone: CameraZone;
  readonly unlocksPlans?: readonly string[];
  readonly requires?: Condition;
}

export const PHASE_IDS = Object.values(PhaseID).filter((id) => typeof id === "number") as PhaseID[];

export const PHASES: Record<PhaseID, PhaseData> = {
  [PhaseID.phase1]: {
    get name() {
      return t("content", "phases.phase1");
    },
    cameraZone: "phase1",
  },
  [PhaseID.phase2]: {
    get name() {
      return t("content", "phases.phase2");
    },
    cameraZone: "all",
    requires: questCompleted(QuestID.phase1Camp, () => t("content", "requirements.completePhase1Camp")),
  },
};
