import { t } from "../content/locales";
import { PHASES, type PhaseID } from "../content/phases";
import Phases from "../systems/core/phases";
import type Condition from "./condition";

export function phaseAtLeast(phase: PhaseID, reason?: string | (() => string)): Condition {
  return {
    watches: ["phases"],
    isMet(scene) {
      return scene.getSystem(Phases).isAtLeast(phase);
    },
    describe() {
      if (reason !== undefined) return typeof reason === "function" ? reason() : reason;
      return t("content", "requirements.reachPhase", { phase: PHASES[phase].name });
    },
  };
}
