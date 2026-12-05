import PlayerStats from "../systems/core/playerStats";
import type Condition from "./condition";

export function hasPlan(plan: string, description: string | (() => string)): Condition {
  return {
    watches: ["plans"],
    isMet(scene) {
      return scene.getSystem(PlayerStats).hasPlan(plan);
    },
    describe() {
      return typeof description === "function" ? description() : description;
    },
  };
}
