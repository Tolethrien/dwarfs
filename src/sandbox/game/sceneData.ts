import { DataKey } from "@axiom/events";
import type World from "./world/world";
import type { Stock } from "./components/common/storage";
import type Buildings from "./systems/mine/buildings";
import type BuildSpace from "./build/space";
import type Shaft from "./actors/shaft";
import type Quests from "./systems/core/quests";

export const WORLD = new DataKey<World>("world");
export const CAMP_STORE = new DataKey<Stock>("campStore");
export const CAMP_BUILDINGS = new DataKey<Buildings>("campBuildings");
export const BUILD_SPACE = new DataKey<BuildSpace>("buildSpace");
export const MINE_SHAFT = new DataKey<Shaft>("mineShaft");
export const QUEST_LOG = new DataKey<Quests>("questLog");
// telemetry: the seed goes to the session recording's header
export const MAP_SEED = new DataKey<number>("mapSeed");
