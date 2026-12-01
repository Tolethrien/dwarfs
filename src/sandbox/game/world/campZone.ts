import Noise from "@axiom/noise";
import SeededRandom from "@axiom/seedRandom";
import { BlocksID } from "../content/blocks";
import { BiomesID } from "../content/biomes";
import { STRUCTURES } from "../content/structures";
import type Terrain from "../systems/world/terrain";
import { shaftColumns } from "./shaftShape";
import type World from "./world";

export const CAMP_ZONE = {
  belowShaft: 11,
  edgeLift: 48,
  edgePower: 1.9,
  wave: { amplitude: 10, frequency: 0.022 },
  detail: { amplitude: 4, frequency: 0.07 },
  warp: { x: 6, y: 6, frequency: 0.03 },
  pockets: {
    perSide: { min: 1, max: 2 },
    radius: { min: 14, max: 22 },
    depth: { min: 12, max: 18 },
    edgeMargin: 28,
    shaftMargin: 32,
  },
  minFloor: 14,
  wall: { min: 2, max: 2, frequency: 0.25, shaftMargin: 0 },
  cracks: { perSide: { min: 2, max: 3 }, width: 2, edgeMargin: 24, shaftMargin: 24 },
  surface: { margin: 12, height: 22 },
  cameraMargin: 4,
};

const SALT = { wave: 13500, detail: 14500, warpX: 15500, warpY: 16500, wall: 17500, pockets: 18500, cracks: 19500 };

const NEIGHBOURS_FOUR = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

const NEIGHBOURS_EIGHT = [
  ...NEIGHBOURS_FOUR,
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

interface WallPocket {
  x: number;
  radius: number;
  delta: number;
}

export function campBaseDepth() {
  return STRUCTURES.shaft.startDepth + CAMP_ZONE.belowShaft;
}

export function campMaxRow() {
  return (
    campBaseDepth() +
    CAMP_ZONE.wave.amplitude +
    CAMP_ZONE.detail.amplitude +
    CAMP_ZONE.warp.y +
    CAMP_ZONE.pockets.depth.max +
    CAMP_ZONE.wall.max +
    8
  );
}

export function campBottomRow(world: World) {
  const width = world.mapInTiles.width;
  let maxRow = 0;
  for (const index of world.campWall) {
    const gy = Math.floor(index / width);
    if (gy > maxRow) maxRow = gy;
  }
  const base = maxRow > 0 ? maxRow + 1 : campMaxRow();
  return Math.min(world.mapInTiles.height, base + CAMP_ZONE.cameraMargin);
}

function generatePockets(width: number, columns: { from: number; to: number }, seed: number): WallPocket[] {
  const random = new SeededRandom(SeededRandom.derive(seed, SALT.pockets));
  const cfg = CAMP_ZONE.pockets;
  const spans = [
    { from: cfg.edgeMargin, to: columns.from - cfg.shaftMargin },
    { from: columns.to + cfg.shaftMargin, to: width - cfg.edgeMargin },
  ];
  const pockets: WallPocket[] = [];
  for (const span of spans) {
    if (span.to <= span.from) continue;
    const count = random.int(cfg.perSide.min, cfg.perSide.max);
    const step = (span.to - span.from) / count;
    for (let index = 0; index < count; index++) {
      const center = span.from + (index + random.float(0.25, 0.75)) * step;
      const radius = random.float(cfg.radius.min, cfg.radius.max);
      const sign = index % 2 === 0 ? 1 : -1;
      const delta = sign * random.float(cfg.depth.min, cfg.depth.max);
      pockets.push({ x: center, radius: radius, delta: delta });
    }
  }
  return pockets;
}

function campFloorAt(noise: Noise, width: number, x: number, pockets: readonly WallPocket[]) {
  const edge = Math.min(1, Math.abs((x + 0.5) / width - 0.5) * 2);
  const lift = CAMP_ZONE.edgeLift * Math.pow(edge, CAMP_ZONE.edgePower);
  // dampen big swings right at the shaft so the shaft opening stays near belowShaft
  const center = width / 2;
  const awayFromShaft = Math.min(1, Math.abs(x - center) / 36);
  const wave = CAMP_ZONE.wave.amplitude * awayFromShaft * noise.fractal1D(x * CAMP_ZONE.wave.frequency + SALT.wave, { octaves: 3 });
  const detail = CAMP_ZONE.detail.amplitude * noise.fractal1D(x * CAMP_ZONE.detail.frequency + SALT.detail, { octaves: 2 });
  let pocketOffset = 0;
  for (const pocket of pockets) {
    const dist = Math.abs(x - pocket.x) / pocket.radius;
    if (dist >= 1) continue;
    const shape = (1 + Math.cos(dist * Math.PI)) * 0.5;
    pocketOffset += pocket.delta * shape;
  }
  return Math.max(CAMP_ZONE.minFloor, campBaseDepth() - lift + wave + detail + pocketOffset);
}

export function placeCampZone(world: World, seed: number) {
  const noise = new Noise(seed);
  const width = world.mapInTiles.width;
  const height = world.mapInTiles.height;
  const scanHeight = Math.min(height, campMaxRow());
  const raw = new Uint8Array(width * scanHeight);
  const columns = shaftColumns(world);
  const pockets = generatePockets(width, columns, seed);
  const warp = CAMP_ZONE.warp;

  for (let gy = 0; gy < scanHeight; gy++) {
    for (let gx = 0; gx < width; gx++) {
      const type = world.getType(gx, gy);
      if (type === BlocksID.void || type === BlocksID.obsidian) continue;
      const wx = gx + warp.x * noise.fractal2D(gx * warp.frequency + SALT.warpX, gy * warp.frequency, { octaves: 2 });
      const wy = gy + warp.y * noise.fractal2D(gx * warp.frequency + SALT.warpY, gy * warp.frequency, { octaves: 2 });
      if (wy < campFloorAt(noise, width, wx, pockets)) raw[gx + gy * width] = 1;
    }
  }

  // keep only the region connected to the top so warps never leave stray pockets under the wall
  const inside = new Uint8Array(width * scanHeight);
  const queue = new Int32Array(width * scanHeight);
  let head = 0;
  let tail = 0;
  for (let gx = 0; gx < width; gx++) {
    for (let gy = 0; gy < 6 && gy < scanHeight; gy++) {
      const index = gx + gy * width;
      if (raw[index] === 0 || inside[index] === 1) continue;
      inside[index] = 1;
      queue[tail++] = index;
    }
  }
  while (head < tail) {
    const index = queue[head++];
    const gx = index % width;
    const gy = Math.floor(index / width);
    for (const neighbour of NEIGHBOURS_FOUR) {
      const nx = gx + neighbour.x;
      const ny = gy + neighbour.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= scanHeight) continue;
      const next = nx + ny * width;
      if (raw[next] === 0 || inside[next] === 1) continue;
      inside[next] = 1;
      queue[tail++] = next;
    }
  }

  const areaId = world.addBiomeArea({ biome: BiomesID.camp });
  const distance = new Uint8Array(width * scanHeight);
  head = 0;
  tail = 0;
  for (let index = 0; index < inside.length; index++) {
    if (inside[index] === 0) continue;
    world.biomes[index] = areaId;
    queue[tail++] = index;
  }

  // 8-neighbour band around the camp zone: tight obsidian wall with no diagonal gaps
  const wall = CAMP_ZONE.wall;
  while (head < tail) {
    const index = queue[head++];
    const step = inside[index] === 1 ? 0 : distance[index];
    if (step >= wall.max) continue;
    const gx = index % width;
    const gy = Math.floor(index / width);
    for (const neighbour of NEIGHBOURS_EIGHT) {
      const nx = gx + neighbour.x;
      const ny = gy + neighbour.y;
      if (nx < 0 || ny < 0 || nx >= width || ny >= scanHeight) continue;
      const next = nx + ny * width;
      if (inside[next] === 1 || distance[next] !== 0) continue;
      distance[next] = step + 1;
      queue[tail++] = next;
    }
  }

  const crackColumns = pickCrackColumns(width, columns, seed);
  const shaftFrom = columns.from - wall.shaftMargin;
  const shaftTo = columns.to + wall.shaftMargin;
  for (let index = 0; index < distance.length; index++) {
    const step = distance[index];
    if (step === 0) continue;
    const gx = index % width;
    const gy = Math.floor(index / width);
    const type = world.getType(gx, gy);
    if (type === BlocksID.void || type === BlocksID.obsidian) continue;
    const thick = step <= wall.min || noise.perlin2D(gx * wall.frequency + SALT.wall, gy * wall.frequency) > 0;
    if (!thick) continue;
    const isCrack = (gx >= shaftFrom && gx <= shaftTo) || crackColumns.has(gx);
    const block = isCrack ? BlocksID.crackedObsidian : BlocksID.obsidian;
    world.setTile(gx, gy, block, world.getLook(gx, gy));
    if (!isCrack) world.campWall.push(index);
  }
}

export function reinforceCampWall(terrain: Terrain) {
  const world = terrain.world;
  const width = world.mapInTiles.width;
  for (const index of world.campWall) {
    const gx = index % width;
    const gy = Math.floor(index / width);
    if (world.getType(gx, gy) === BlocksID.obsidian) terrain.place(gx, gy, BlocksID.reinforcedObsidian);
  }
}

function pickCrackColumns(width: number, columns: { from: number; to: number }, seed: number): Set<number> {
  const random = new SeededRandom(SeededRandom.derive(seed, SALT.cracks));
  const cfg = CAMP_ZONE.cracks;
  const spans = [
    { from: cfg.edgeMargin, to: columns.from - cfg.shaftMargin },
    { from: columns.to + cfg.shaftMargin, to: width - cfg.edgeMargin },
  ];
  const result = new Set<number>();
  for (const span of spans) {
    if (span.to <= span.from) continue;
    const count = random.int(cfg.perSide.min, cfg.perSide.max);
    const step = (span.to - span.from) / count;
    for (let index = 0; index < count; index++) {
      const start = Math.round(span.from + (index + random.float(0.25, 0.75)) * step);
      for (let dx = 0; dx < cfg.width; dx++) result.add(start + dx);
    }
  }
  return result;
}

export function isInCampMine(world: World, gx: number, gy: number) {
  return world.getBiome(gx, gy) === BiomesID.camp;
}

export type CampEdgeSide = "top" | "bottom" | "left" | "right";

export interface CampEdge {
  readonly gx: number;
  readonly gy: number;
  readonly side: CampEdgeSide;
}

export function campZoneEdges(world: World): CampEdge[] {
  const edges: CampEdge[] = [];
  const width = world.mapInTiles.width;
  const maxY = Math.min(world.mapInTiles.height - 1, campMaxRow());
  const columns = shaftColumns(world);
  for (let gy = 0; gy <= maxY; gy++) {
    for (let gx = 0; gx < width; gx++) {
      if (gx >= columns.from && gx <= columns.to) continue;
      if (!isInCampMine(world, gx, gy)) continue;
      if (!isInCampMine(world, gx, gy - 1)) edges.push({ gx: gx, gy: gy, side: "top" });
      if (!isInCampMine(world, gx, gy + 1)) edges.push({ gx: gx, gy: gy, side: "bottom" });
      if (!isInCampMine(world, gx - 1, gy)) edges.push({ gx: gx, gy: gy, side: "left" });
      if (!isInCampMine(world, gx + 1, gy)) edges.push({ gx: gx, gy: gy, side: "right" });
    }
  }
  return edges;
}

export function campSurfaceAreas(world: World): Box[] {
  const columns = shaftColumns(world);
  const margin = CAMP_ZONE.surface.margin;
  const height = CAMP_ZONE.surface.height;
  const rightFrom = columns.to + 1;
  const rightWidth = world.mapInTiles.width - margin - rightFrom;
  return [
    { x: margin, y: -height, w: columns.from - margin, h: height },
    { x: rightFrom, y: -height, w: rightWidth, h: height },
  ];
}
