import type PragmaScene from "@pragma/scene";
import { assert } from "@axiom/utils";
import Structure from "../actors/structure";
import MagicBarrier from "../actors/magicBarrier";
import Flare from "../actors/flare";
import Driller from "../actors/driller";
import Durability from "../components/structures/durability";
import BarrierField from "../components/mine/barrierField";
import Ballistic from "../components/projectiles/ballistic";
import DrillFlight from "../components/projectiles/drillFlight";
import { makeStructure, structureConfig } from "../build/blueprints";
import { LAUNCH_ITEMS, type DrillerItemData, type FlareItemData } from "../content/items";
import { ResourcesID } from "../content/resources";
import { savedSection, type SaveIn, type SaveOut, type SaveSection } from "./saveFile";

// actors without an owning system (palisades, barriers, projectiles): found in the scene by their class
export function looseActorSections(scene: PragmaScene): SaveSection[] {
  return [
    { tag: "structures", write: (out) => saveStructures(scene, out) },
    { tag: "barriers", write: (out) => saveBarriers(scene, out) },
    { tag: "projectiles", write: (out) => saveProjectiles(scene, out) },
  ];
}

export function loadLooseActors(scene: PragmaScene) {
  const structures = savedSection(scene, "structures");
  if (structures) loadStructures(scene, structures);
  const barriers = savedSection(scene, "barriers");
  if (barriers) loadBarriers(scene, barriers);
  const projectiles = savedSection(scene, "projectiles");
  if (projectiles) loadProjectiles(scene, projectiles);
}

function actorsOf<T extends abstract new (...args: never[]) => unknown>(
  scene: PragmaScene,
  type: T,
): InstanceType<T>[] {
  return [...scene.getAllActors].filter((actor) => actor instanceof type) as InstanceType<T>[];
}

function saveStructures(scene: PragmaScene, out: SaveOut) {
  out.list(actorsOf(scene, Structure), (structure) => structure.save(out));
}

function saveBarriers(scene: PragmaScene, out: SaveOut) {
  const fields = actorsOf(scene, MagicBarrier)
    .map((barrier) => barrier.getComponent(BarrierField))
    .filter((field) => field?.isLasting) as BarrierField[];
  out.list(fields, (field) => field.save(out));
}

function saveProjectiles(scene: PragmaScene, out: SaveOut) {
  const flares = actorsOf(scene, Flare).map((flare) => {
    const ballistic = flare.getComponent(Ballistic);
    assert(ballistic !== undefined, "Flare has no Ballistic");
    return ballistic;
  });
  out.list(flares, (ballistic) => ballistic.save(out));
  const drillers = actorsOf(scene, Driller).map((driller) => {
    const flight = driller.getComponent(DrillFlight);
    assert(flight !== undefined, "Driller has no DrillFlight");
    return flight;
  });
  out.list(drillers, (flight) => flight.save(out));
}

function loadStructures(scene: PragmaScene, saved: SaveIn) {
  saved.readEach(() => {
    const read = Structure.read(saved);
    const structure = makeStructure(structureConfig(read.element), read.rect);
    const durability = structure.getComponent(Durability);
    if (durability && read.hp !== undefined) durability.hp = read.hp;
    scene.spawnActor(structure);
  });
}

function loadBarriers(scene: PragmaScene, saved: SaveIn) {
  saved.readEach(() => {
    const barrier = new MagicBarrier(BarrierField.read(saved));
    barrier.getComponent(BarrierField)?.load(saved);
    scene.spawnActor(barrier);
  });
}

// the item's numbers come from the item, the flight from the save
function loadProjectiles(scene: PragmaScene, saved: SaveIn) {
  saved.readEach(() => {
    const flare = new Flare({
      position: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      power: 0,
      item: LAUNCH_ITEMS[ResourcesID.flare] as FlareItemData,
    });
    flare.getComponent(Ballistic)?.load(saved);
    scene.spawnActor(flare);
  });
  saved.readEach(() => {
    const driller = new Driller({
      ...DrillFlight.read(saved),
      item: LAUNCH_ITEMS[ResourcesID.driller] as DrillerItemData,
    });
    driller.getComponent(DrillFlight)?.load(saved);
    scene.spawnActor(driller);
  });
}
