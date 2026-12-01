import { BUILDINGS, type BuildingsID } from "../content/structures";
import { CAMP_BUILDINGS } from "../sceneData";
import type Condition from "./condition";

export function hasBuilding(id: BuildingsID): Condition {
  return {
    watches: ["buildings"],
    isMet(scene) {
      return scene.sharedData.require(CAMP_BUILDINGS).isStanding(id);
    },
    describe() {
      return `Needs ${BUILDINGS[id].name}`;
    },
  };
}
