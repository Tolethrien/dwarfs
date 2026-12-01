import Grid from "@axiom/grid";
import { BlocksID } from "../content/blocks";
import { STRUCTURES } from "../content/structures";
import type Terrain from "../systems/world/terrain";
import type { ShaftSide } from "./buildingShape";
import { bodyRailConnectors, bodyRailEnds } from "./railShape";
import { shaftColumns } from "./shaftShape";
import type World from "./world";

export function stationFootprint(body: Box): Box {
  return { x: body.x - 1, y: body.y, w: body.w + 2, h: body.h };
}

export function stationConnectors(body: Box): Position2D[] {
  return bodyRailConnectors(body);
}

export function stationRailEnds(body: Box): Position2D[] {
  return bodyRailEnds(body);
}

export function stationBodyAt(tile: Position2D): Box {
  const body = STRUCTURES.station.look.body;
  return {
    x: tile.x - Math.floor(body.width / 2),
    y: tile.y - Math.floor(body.height / 2),
    w: body.width,
    h: body.height,
  };
}

export function clearStation(terrain: Terrain, body: Box) {
  for (const tile of [...Grid.tilesIn(body), ...stationConnectors(body)]) terrain.place(tile.x, tile.y, BlocksID.air);
}

export function standStation(terrain: Terrain, body: Box) {
  for (let gy = body.y; gy < body.y + body.h; gy++)
    for (let gx = body.x; gx < body.x + body.w; gx++) terrain.place(gx, gy, BlocksID.structure);
  for (const connector of stationConnectors(body)) terrain.place(connector.x, connector.y, BlocksID.rail);
}

export function shaftLauncherAt(world: World, tile: Position2D): { body: Box; side: ShaftSide } {
  const columns = shaftColumns(world);
  const middle = (columns.from + columns.to + 1) / 2;
  const side: ShaftSide = tile.x < middle ? "left" : "right";
  const size = STRUCTURES.shaftLauncher.body;
  const x = side === "left" ? columns.from - size.width : columns.to + 1;
  const y = tile.y - Math.floor(size.height / 2);
  return { body: { x: x, y: y, w: size.width, h: size.height }, side: side };
}

export function standShaftLauncher(terrain: Terrain, body: Box) {
  for (const tile of Grid.tilesIn(body)) terrain.place(tile.x, tile.y, BlocksID.structure);
}

export function clearShaftLauncher(terrain: Terrain, body: Box) {
  for (const tile of Grid.tilesIn(body)) terrain.place(tile.x, tile.y, BlocksID.air);
}

export function crackLauncherBodyAt(tile: Position2D): Box {
  const size = STRUCTURES.crackLauncher.body;
  return {
    x: tile.x - Math.floor(size.width / 2),
    y: tile.y - Math.floor(size.height / 2),
    w: size.width,
    h: size.height,
  };
}

// cracked obsidian directly under every column of the launcher's body, through the full thickness of the wall
export function crackTilesUnder(world: World, body: Box): Position2D[] {
  const tiles: Position2D[] = [];
  const startY = body.y + body.h;
  const maxDepth = STRUCTURES.crackLauncher.scanDepth;
  for (let gx = body.x; gx < body.x + body.w; gx++) {
    let found = false;
    for (let step = 0; step < maxDepth; step++) {
      const gy = startY + step;
      if (!world.inside(gx, gy)) break;
      const type = world.getType(gx, gy);
      if (type === BlocksID.crackedObsidian) {
        tiles.push({ x: gx, y: gy });
        found = true;
      } else if (found || (step === 0 && type !== BlocksID.air)) {
        break;
      }
    }
    if (!found) return [];
  }
  return tiles;
}
