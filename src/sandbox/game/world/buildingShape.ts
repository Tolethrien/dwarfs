import { BUILDINGS, type BuildingsID } from "../content/structures";
import { SURFACE } from "../content/surface";
import { bodyRailConnectors, bodyRailEnds } from "./railShape";
import { shaftColumns } from "./shaftShape";
import type World from "./world";

export type ShaftSide = "left" | "right";
export type BuildingMode = "surface" | "shaft" | "free";

export const BUILDING_ISLAND = {
  depth: 3,
  shaftSnapExtra: 2,
};

export interface BuildingPlace {
  mode: BuildingMode;
  side: ShaftSide;
  base: Box;
  reserve: Box;
}

export interface BuildingSprite {
  box: Box;
  crop: Crop;
  flip: boolean;
  // world pixels, mirrored with the sprite
  door: Position2D | undefined;
}

export function buildingPlaceAt(world: World, id: BuildingsID, tile: Position2D): BuildingPlace {
  const data = BUILDINGS[id];
  const columns = shaftColumns(world);
  const middle = (columns.from + columns.to + 1) / 2;
  const side: ShaftSide = tile.x < middle ? "left" : "right";
  const width = data.size.width;
  const height = data.size.height;

  if (data.placement === "surface") {
    let baseX = tile.x - Math.floor(width / 2);
    if (side === "left") baseX = Math.min(baseX, columns.from - width);
    else baseX = Math.max(baseX, columns.to + 1);
    const base = { x: baseX, y: -height, w: width, h: height };
    return { mode: "surface", side: side, base: base, reserve: { ...base } };
  }

  const top = tile.y - Math.floor(height / 2);
  const snapReach = width + BUILDING_ISLAND.shaftSnapExtra;
  const nearShaft = tile.x >= columns.from - snapReach && tile.x <= columns.to + snapReach && top + height <= world.shaftDepth;
  const reserve = data.reserve;

  if (nearShaft) {
    const baseX = side === "left" ? columns.from - width : columns.to + 1;
    return {
      mode: "shaft",
      side: side,
      base: { x: baseX, y: top, w: width, h: height },
      reserve: {
        x: side === "left" ? baseX - reserve.away : baseX,
        y: top - reserve.up,
        w: width + reserve.away,
        h: height + reserve.up + reserve.down,
      },
    };
  }

  const baseX = tile.x - Math.floor(width / 2);
  const down = Math.max(reserve.down, BUILDING_ISLAND.depth);
  return {
    mode: "free",
    side: side,
    base: { x: baseX, y: top, w: width, h: height },
    reserve: {
      x: baseX - 1,
      y: top - reserve.up,
      w: width + 2,
      h: height + reserve.up + down,
    },
  };
}

export function buildingConnectors(base: Box): Position2D[] {
  return bodyRailConnectors(base);
}

export function buildingRailEnds(base: Box): Position2D[] {
  return bodyRailEnds(base);
}

// rocky island supporting a freestanding building so it never floats in open air
export function buildingIslandTiles(base: Box): Position2D[] {
  const tiles: Position2D[] = [];
  const startY = base.y + base.h;
  const insets = [-1, 0, 2];
  for (let row = 0; row < BUILDING_ISLAND.depth; row++) {
    const inset = insets[row] ?? row;
    const fromX = base.x + inset;
    const toX = base.x + base.w - 1 - inset;
    for (let gx = fromX; gx <= toX; gx++) tiles.push({ x: gx, y: startY + row });
  }
  return tiles;
}

// where a building's sprite lies in the world, for its look and for the mist's mask: drawn for the
// left side of the shaft (the wall beam at the right, on the shaft's post), mirrored for the right
export function buildingSprite(id: BuildingsID, place: BuildingPlace, tile: number): BuildingSprite {
  const data = BUILDINGS[id];
  const base = place.base;
  const onShaft = place.mode === "shaft";
  const beam = onShaft && data.wallBeam ? tile : 0;
  const flip = place.side === "right";
  const ground = place.mode === "surface" ? SURFACE.ground : 0;
  let x: number;
  if (onShaft) x = flip ? base.x * tile - beam : (base.x + base.w) * tile + beam - data.sprite.width;
  else x = (base.x + base.w / 2) * tile - data.sprite.width / 2;
  const box = {
    x: x,
    y: (base.y + base.h) * tile - data.sprite.height - ground,
    w: data.sprite.width,
    h: data.sprite.height,
  };
  const door = data.door;
  return {
    box: box,
    crop: data.sprite,
    flip: flip,
    door: door && { x: box.x + (flip ? box.w - door.x : door.x), y: box.y + door.y },
  };
}
