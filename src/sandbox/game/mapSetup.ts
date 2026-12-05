import Pragma from "@pragma/pragma";
import { debug } from "@debug";
import Calendar from "./systems/core/calendar";
import Conditions from "./systems/core/conditions";
import Director from "./systems/core/director";
import GameEvents from "./systems/core/gameEvents";
import GameMode from "./systems/core/gameMode";
import Glossary from "./systems/core/glossary";
import Phases from "./systems/core/phases";
import PlayerStats from "./systems/core/playerStats";
import Quests from "./systems/core/quests";
import StoryEvents from "./systems/core/storyEvents";
import BallPhysics from "./systems/world/ballPhysics";
import Biomes from "./systems/world/biomes";
import Decos from "./systems/world/decos";
import Discovery from "./systems/world/discovery";
import MapView from "./systems/world/mapView";
import Sounds from "./systems/world/sounds";
import Terrain from "./systems/world/terrain";
import Vfx from "./systems/world/vfx";
import Buffs from "./systems/dwarfs/buffs";
import Roster from "./systems/dwarfs/roster";
import Workforce from "./systems/dwarfs/workforce";
import BuildMode from "./systems/mine/buildMode";
import Buildings from "./systems/mine/buildings";
import Rails from "./systems/mine/rails";
import ShootMode from "./systems/mine/shootMode";
import PilotMode from "./systems/mine/pilotMode";
import Stations from "./systems/mine/stations";
import Transport from "./systems/mine/transport";
import GameUI from "./systems/ui/gameUI";
import Inbox from "./systems/ui/inbox";
import BuildSpace from "./build/space";
import { Stock, STORAGE } from "./components/common/storage";
import {
  BUILD_SPACE,
  CAMP_STORE,
  LOADED_SAVE,
  MAP_SEED,
  MINE_SHAFT,
  SAVE_SLOT,
  WORLD,
} from "./sceneData";
import type { LoadedSave } from "./save/saveFile";
import SaveGame from "./save/saveGame";
import World from "./world/world";
import { shaftColumns } from "./world/shaftShape";
import Shaft from "./actors/shaft";
import { generateMap, MAP_GEN } from "./mapGen/mapGen";
import { introAhead } from "./content/events/storyEvents";
import { DEBUG_CATEGORIES } from "../debug/categories";
import CrewDebug from "../debug/systems/crew";
import NetworkDebug from "../debug/systems/network";
import CampDebug from "../debug/systems/camp";
import StoryDebug from "../debug/systems/story";
import TuneDebug from "../debug/systems/tune";
import ToolsDebug from "../debug/systems/tools";
import LookDebug from "../debug/systems/look";
import VfxDebug from "../debug/systems/vfx";
import MapGenDebug from "../debug/systems/mapGen";
import RecordDebug from "../debug/systems/record";
import BalanceDebug from "../debug/systems/balance";
import SaveDebug from "../debug/systems/save";
import { exposeCommands } from "../debug/pages";

// a loaded game carries its seed in the save
export interface GameStart {
  slot: string;
  seed: number;
  save?: LoadedSave;
}

export function startGame(start: GameStart) {
  const seed = start.seed;
  debug.tweak.categories("game", DEBUG_CATEGORIES);
  exposeCommands();
  const scene = Pragma.addScene("game");
  const world = new World(MAP_GEN.world);
  generateMap(world, seed);
  const savedWorld = start.save?.section("world");
  if (savedWorld) world.load(savedWorld);
  scene.sharedData.add(WORLD, world);
  // telemetry: the seed goes to the session recording's header
  scene.sharedData.add(MAP_SEED, seed);
  scene.sharedData.add(SAVE_SLOT, start.slot);
  if (start.save) scene.sharedData.add(LOADED_SAVE, start.save);
  const store = new Stock(start.save ? {} : STORAGE.start);
  const stored = start.save?.section("store");
  if (stored) store.load(stored);
  scene.sharedData.add(CAMP_STORE, store);
  scene.sharedData.add(BUILD_SPACE, new BuildSpace(MAP_GEN.world.tileInPixels));
  // made before the systems, the intro puts it on the scene
  const shaft = new Shaft({
    position: {
      x: shaftColumns(world).from * MAP_GEN.world.tileInPixels,
      y: 0,
    },
    seed: seed,
  });
  scene.sharedData.add(MINE_SHAFT, shaft);

  scene.addSystem(GameEvents);
  scene.addSystem(GameMode);
  scene.addSystem(Calendar);
  scene.addSystem(Terrain);
  scene.addSystem(MapView);
  scene.addSystem(Decos);
  scene.addSystem(Vfx);
  scene.addSystem(Sounds);
  scene.addSystem(PlayerStats);
  scene.addSystem(Glossary);
  scene.addSystem(BallPhysics);
  scene.addSystem(Biomes);
  scene.addSystem(Discovery);
  scene.addSystem(Director);
  scene.addSystem(Buffs);
  scene.addSystem(Workforce);
  scene.addSystem(Roster);
  scene.addSystem(Inbox);
  scene.addSystem(Rails);
  scene.addSystem(Transport);
  scene.addSystem(Stations);
  scene.addSystem(Buildings);
  scene.addSystem(Conditions);
  scene.addSystem(Quests);
  scene.addSystem(Phases);
  scene.addSystem(GameUI);
  scene.addSystem(BuildMode);
  scene.addSystem(ShootMode);
  scene.addSystem(PilotMode);
  scene.addSystem(StoryEvents, shaft);
  scene.addSystem(SaveGame);

  scene.addSystem(ToolsDebug);
  scene.addSystem(CrewDebug);
  scene.addSystem(NetworkDebug);
  scene.addSystem(CampDebug);
  scene.addSystem(StoryDebug);
  scene.addSystem(TuneDebug);
  scene.addSystem(LookDebug);
  scene.addSystem(VfxDebug);
  scene.addSystem(MapGenDebug);
  scene.addSystem(RecordDebug);
  scene.addSystem(BalanceDebug);
  scene.addSystem(SaveDebug);

  if (!introAhead(scene)) scene.spawnActor(shaft);
}
