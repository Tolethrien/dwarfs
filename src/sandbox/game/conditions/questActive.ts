import { QUEST_LOG } from "../sceneData";
import type Condition from "./condition";

export function questActive(id: string, description?: string): Condition {
  return {
    watches: ["quests"],
    isMet(scene) {
      return scene.sharedData.require(QUEST_LOG).isActive(id);
    },
    describe() {
      return description ?? `Quest "${id}" is active`;
    },
  };
}
