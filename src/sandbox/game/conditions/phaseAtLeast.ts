import { PHASES, type PhaseID } from "../content/phases";
import Phases from "../systems/core/phases";
import type Condition from "./condition";

export function phaseAtLeast(phase: PhaseID, reason?: string): Condition {
  return {
    watches: ["phases"],
    isMet(scene) {
      return scene.getSystem(Phases).isAtLeast(phase);
    },
    describe() {
      return reason ?? `Reach ${PHASES[phase].name}`;
    },
  };
}
