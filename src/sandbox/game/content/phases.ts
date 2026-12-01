import type Condition from "../conditions/condition";
import { questCompleted } from "../conditions/questCompleted";
import type { CameraZone } from "../systems/core/director";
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
    name: "Phase 1 — Camp Grotto",
    cameraZone: "phase1",
  },
  [PhaseID.phase2]: {
    name: "Phase 2 — Deep Mine",
    cameraZone: "all",
    requires: questCompleted(QuestID.phase1Camp, "Complete Establish the Camp"),
  },
};
