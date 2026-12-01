import { QUEST_LOG } from "../sceneData";
import type Condition from "./condition";

export function questCompleted(id: string, description?: string): Condition {
  return {
    watches: ["quests"],
    isMet(scene) {
      return scene.sharedData.require(QUEST_LOG).isCompleted(id);
    },
    describe() {
      return description ?? `Complete quest "${id}"`;
    },
  };
}
