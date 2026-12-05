import PragmaSystem from "@pragma/system";
import Grid from "@axiom/grid";
import InputManager from "@engine/inputManager";
import { Camera } from "@engine/camera/camera";
import { assert } from "@axiom/utils";
import type { Signal } from "@axiom/events";
import { BlocksID } from "../../content/blocks";
import { BUILDINGS, BuildingsID } from "../../content/structures";
import Building from "../../actors/building";
import BuildFootprint from "../../components/structures/buildFootprint";
import Headquarters, { shaftLimitAt } from "../../components/buildings/headquarters";
import BuildingLook from "../../components/buildings/buildingLook";
import { CAMP_BUILDINGS, CAMP_STORE } from "../../sceneData";
import { shaftColumns } from "../../world/shaftShape";
import {
  buildingConnectors,
  buildingIslandTiles,
  buildingRailEnds,
  buildingSprite,
  type BuildingPlace,
  type ShaftSide,
} from "../../world/buildingShape";
import { SURFACE } from "../../content/surface";
import { introAhead } from "../../content/events/storyEvents";
import GameGlobals from "../../gpu/gameGlobals";
import GameEvents from "../core/gameEvents";
import Terrain from "../world/terrain";
import Transport from "./transport";
import Vfx from "../world/vfx";
import { savedSection, type SaveIn, type SaveOut } from "../../save/saveFile";

const BUILDING_MODES = ["surface", "shaft", "free"] as const;
const SHAFT_SIDES = ["left", "right"] as const;
const HQ_OFFSET = 50;

interface Built {
  place: BuildingPlace;
  actor: Building;
}

export interface BuildingsSignals {
  changed: Signal<void>;
  built: Signal<BuildingsID>;
}

export default class Buildings extends PragmaSystem {
  private readonly built = new Map<BuildingsID, Built>();
  // pressed on this building: released on it too, it was a click
  private pressed: Building | undefined;
  private readonly clickFilters = new Set<ReadonlySet<BuildingsID>>();
  declare private events: GameEvents;
  declare private terrain: Terrain;
  declare private transport: Transport;
  declare private vfx: Vfx;

  constructor(internal: InternalPSProps) {
    super(internal);
    this.scene.sharedData.add(CAMP_BUILDINGS, this);
  }

  awake(): void {
    this.events = this.scene.getSystem(GameEvents);
    this.terrain = this.scene.getSystem(Terrain);
    this.transport = this.scene.getSystem(Transport);
    this.vfx = this.scene.getSystem(Vfx);
    const saved = savedSection(this.scene, "buildings");
    if (saved) {
      this.load(saved);
      return;
    }
    const showAtStart = !introAhead(this.scene);
    this.build(BuildingsID.headquarters, this.surfacePlace(BuildingsID.headquarters, "right", HQ_OFFSET), showAtStart);
  }

  public save(out: SaveOut) {
    out.map(this.built, (id, built) => {
      out.enumId("buildings", id);
      out.string(built.place.mode);
      out.string(built.place.side);
      out.box(built.place.base);
      out.box(built.place.reserve);
      out.bool(built.actor.getVisibility());
      out.nested((inner) => built.actor.save(inner));
    });
  }

  // their rooms, islands and connectors are in the saved map already
  private load(saved: SaveIn) {
    saved.readEach(() => {
      const id = saved.enumId("buildings");
      const place: BuildingPlace = {
        mode: saved.oneOf(BUILDING_MODES),
        side: saved.oneOf(SHAFT_SIDES),
        base: saved.box(),
        reserve: saved.box(),
      };
      const shown = saved.bool();
      this.raise(id, place, shown, saved.nested());
    });
  }

  update(): void {
    if (InputManager.onActionPressed("select")) this.pressed = this.underMouse();
    if (!InputManager.onActionReleased("select")) return;
    const target = this.underMouse();
    if (target && target === this.pressed) target.events.emit("open", undefined);
    this.pressed = undefined;
  }

  public placeOf(id: BuildingsID) {
    return this.built.get(id)?.place;
  }

  public actorOf(id: BuildingsID) {
    return this.built.get(id)?.actor;
  }

  public highlight(id: BuildingsID, on: boolean) {
    const built = this.built.get(id);
    assert(built !== undefined, `No ${BUILDINGS[id].name} is built to highlight`);
    const look = built.actor.getComponent(BuildingLook);
    assert(look !== undefined, `The ${BUILDINGS[id].name} has no BuildingLook`);
    look.highlighted = on;
    this.vfx.spotlight(on ? look.box : undefined);
  }

  public get builtIds() {
    return [...this.built.keys()];
  }

  public get railBodies(): Box[] {
    const bodies: Box[] = [];
    for (const built of this.built.values()) {
      if (built.actor.getVisibility() && built.place.mode === "free") bodies.push(built.place.base);
    }
    return bodies;
  }

  public get railLinks(): Position2D[][] {
    return this.railBodies.map((body) => buildingRailEnds(body));
  }

  public get railAnchors(): Position2D[] {
    return this.railBodies.flatMap((body) => buildingRailEnds(body));
  }

  public setMineLevel(level: number) {
    this.headquarters().level = level;
  }

  // nothing can be built before the headquarters stands
  public get mineLevel() {
    return this.isStanding(BuildingsID.headquarters) ? this.headquarters().level : 0;
  }

  // the headquarters is there from the start, hidden until the intro raises it: it's the camp's store
  public isStanding(id: BuildingsID) {
    return this.built.get(id)?.actor.getVisibility() ?? false;
  }

  public get store() {
    return this.scene.sharedData.require(CAMP_STORE);
  }

  public show(id: BuildingsID, shown: boolean) {
    const built = this.built.get(id);
    assert(built !== undefined, `No ${BUILDINGS[id].name} is built to show`);
    const appeared = shown && !built.actor.getVisibility();
    built.actor.setVisibility(shown);
    this.transport.setDoor(id, shown ? built.place : undefined);
    this.maskMist();
    this.events.buildings.changed.emit(undefined);
    if (appeared) this.events.buildings.built.emit(id);
  }

  // the deepest row the shaft may be dug to
  public get shaftLimit() {
    return shaftLimitAt(this.mineLevel);
  }

  private headquarters() {
    const built = this.built.get(BuildingsID.headquarters);
    assert(built !== undefined, "No headquarters is built");
    const headquarters = built.actor.getComponent(Headquarters);
    assert(headquarters !== undefined, "The headquarters has no Headquarters");
    return headquarters;
  }

  public restrictClicks(allow: readonly BuildingsID[] | "none") {
    const allowed = new Set<BuildingsID>(allow === "none" ? [] : allow);
    this.clickFilters.add(allowed);
    let active = true;
    return {
      release: () => {
        if (!active) return;
        active = false;
        this.clickFilters.delete(allowed);
      },
    };
  }

  private underMouse() {
    const tile = this.terrain.worldToTile(Camera.screenToWorld(InputManager.getMousePos()));
    for (const [id, built] of this.built) {
      if (!this.isClickable(id)) continue;
      if (!built.actor.getVisibility()) continue;
      if (Grid.isTileInBox(built.place.base, tile)) return built.actor;
    }
    return undefined;
  }

  private isClickable(id: BuildingsID) {
    for (const allowed of this.clickFilters) {
      if (!allowed.has(id)) return false;
    }
    return true;
  }

  public buildMarket() {
    this.build(BuildingsID.market, this.surfacePlace(BuildingsID.market, "left"));
  }

  public buildAgh() {
    const offset = HQ_OFFSET + BUILDINGS[BuildingsID.headquarters].size.width + 2;
    this.build(BuildingsID.agh, this.surfacePlace(BuildingsID.agh, "right", offset));
  }

  private surfacePlace(id: BuildingsID, side: ShaftSide, offset = 0): BuildingPlace {
    const size = BUILDINGS[id].size;
    const columns = shaftColumns(this.terrain.world);
    const x = side === "left" ? columns.from - size.width - offset : columns.to + 1 + offset;
    const base = { x: x, y: -size.height, w: size.width, h: size.height };
    return { mode: "surface", side: side, base: base, reserve: { ...base } };
  }

  public build(id: BuildingsID, place: BuildingPlace, shown = true) {
    const inMine = place.mode !== "surface";
    if (inMine) for (const tile of Grid.tilesIn(place.base)) this.terrain.place(tile.x, tile.y, BlocksID.building);
    if (place.mode === "free") {
      for (const tile of buildingIslandTiles(place.base)) {
        if (!this.terrain.world.inside(tile.x, tile.y)) continue;
        if (this.terrain.world.getType(tile.x, tile.y) === BlocksID.air) this.terrain.place(tile.x, tile.y, BlocksID.stone);
        this.terrain.setLocked(tile.x, tile.y, true, true);
      }
      for (const connector of buildingConnectors(place.base)) this.terrain.place(connector.x, connector.y, BlocksID.rail);
    }
    this.raise(id, place, shown);
    this.events.buildings.changed.emit(undefined);
    if (shown) this.events.buildings.built.emit(id);
  }

  private raise(id: BuildingsID, place: BuildingPlace, shown: boolean, saved?: SaveIn) {
    const tile = this.terrain.tile;
    const base = place.base;
    const ground = place.mode === "surface" ? SURFACE.ground : 0;
    const middle = { x: (base.x + base.w / 2) * tile, y: (base.y + base.h / 2) * tile - ground };
    const building = new Building({ id: id, place: place, position: middle, saved: saved });
    building.setVisibility(shown);
    this.built.set(id, { place: place, actor: building });
    this.maskMist();
    if (shown) this.transport.setDoor(id, place);
    this.scene.spawnActor(building);
  }

  // its room stays dug out; the headquarters only hides, it keeps the store
  public remove(id: BuildingsID) {
    if (id === BuildingsID.headquarters) {
      this.show(id, false);
      return;
    }
    const built = this.built.get(id);
    assert(built !== undefined, `No ${BUILDINGS[id].name} is built`);
    if (built.place.mode !== "surface")
      for (const tile of Grid.tilesIn(built.place.base)) this.terrain.place(tile.x, tile.y, BlocksID.air);
    if (built.place.mode === "free") {
      for (const connector of buildingConnectors(built.place.base)) this.terrain.place(connector.x, connector.y, BlocksID.air);
      for (const tile of buildingIslandTiles(built.place.base)) this.terrain.setLocked(tile.x, tile.y, false, true);
    }
    built.actor.getComponent(BuildFootprint)?.detach();
    this.built.delete(id);
    if (this.pressed === built.actor) this.pressed = undefined;
    this.maskMist();
    this.transport.setDoor(id, undefined);
    this.scene.deleteActor(built.actor);
    this.events.buildings.changed.emit(undefined);
  }

  private maskMist() {
    const tile = this.terrain.tile;
    const shown = [...this.built].filter(([, built]) => built.actor.getVisibility());
    GameGlobals.setBuildings(shown.map(([id, built]) => buildingSprite(id, built.place, tile)));
  }
}
