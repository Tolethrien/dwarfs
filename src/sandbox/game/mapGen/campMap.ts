import AxiomMath from "@axiom/math";
import Noise from "@axiom/noise";
import SeededRandom from "@axiom/seedRandom";
import { BlocksID } from "../content/blocks";
import { campMaxRow, isInCampMine } from "../world/campZone";
import { shaftColumns } from "../world/shaftShape";
import type World from "../world/world";

interface Range {
  min: number;
  max: number;
}

interface ChamberStage {
  dist: Range;
  rx: Range;
  ry: Range;
  rimNests: Range;
  rimSize: Range;
}

interface RockRing {
  dist: Range;
  perSide: number;
  size: Range;
  spacing: number;
}

interface Chamber {
  side: -1 | 1;
  stage: number;
  center: Position2D;
  rx: number;
  ry: number;
}

interface CampBounds {
  width: number;
  maxRow: number;
  shaft: { from: number; to: number };
  top: Int16Array;
  bottom: Int16Array;
}

export const CAMP_MAP = {
  margin: {
    oreShaft: 3,
    oreTop: 11,
    caveShaft: 7,
    caveTop: 16,
    caveWall: 3,
  },
  caves: {
    trailsPerSide: 2,
    trailDepths: [
      { min: 0.24, max: 0.44 },
      { min: 0.58, max: 0.82 },
    ] as Range[],
    trailShift: {
      near: { min: 0, max: 6 },
      far: { min: 18, max: 34 },
      stageFactor: [1, 0.5, 0.15],
      maxDist: 124,
    },
    stages: [
      { dist: { min: 14, max: 26 }, rx: { min: 4.5, max: 6.8 }, ry: { min: 2.6, max: 3.8 }, rimNests: { min: 2, max: 2 }, rimSize: { min: 10, max: 16 } },
      { dist: { min: 44, max: 72 }, rx: { min: 6.0, max: 9.2 }, ry: { min: 3.3, max: 5.0 }, rimNests: { min: 2, max: 3 }, rimSize: { min: 16, max: 26 } },
      { dist: { min: 84, max: 118 }, rx: { min: 6.5, max: 10.2 }, ry: { min: 3.5, max: 5.4 }, rimNests: { min: 3, max: 4 }, rimSize: { min: 22, max: 34 } },
    ] as ChamberStage[],
    jag: 0.34,
    noiseFrequency: 0.18,
    corridor: {
      openChance: 0.55,
      radius: { min: 1.6, max: 2.2 },
      wobble: 2.5,
      wobbleFrequency: 0.12,
      plugLength: { min: 2.5, max: 4.5 },
    },
    rim: {
      spacing: 7,
      depthPenalty: 0.9,
      noiseWeight: 0.85,
      fossilStage: 2,
      fossilChance: 0.65,
      fossilSize: { min: 3, max: 5 },
    },
  },
  starter: {
    dist: { min: 5, max: 18 },
    perSide: 4,
    size: { min: 14, max: 22 },
    minGap: 7,
  },
  rings: [
    { dist: { min: 8, max: 34 }, perSide: 3, size: { min: 12, max: 20 }, spacing: 11 },
    { dist: { min: 34, max: 78 }, perSide: 6, size: { min: 22, max: 38 }, spacing: 14 },
    { dist: { min: 78, max: 132 }, perSide: 5, size: { min: 34, max: 58 }, spacing: 16 },
  ] as RockRing[],
  shapes: {
    coal: { aspect: 2.3, maxAngle: 0.36, jag: 0.45, frequency: 0.28 },
    iron: { aspect: 1.45, maxAngle: 1.25, jag: 0.55, frequency: 0.32 },
  },
};

const SALT = { caves: 21000, rim: 22000, starter: 23000, rings: 24000, shape: 25000 };

const SIDES: readonly (-1 | 1)[] = [-1, 1];

const NEIGHBOURS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function populateCampMine(world: World, seed: number) {
  const noise = new Noise(seed);
  const bounds = buildBounds(world);
  const chambers = carveCampCaves(world, bounds, noise, new SeededRandom(SeededRandom.derive(seed, SALT.caves)));
  const placedCenters: Position2D[] = [];
  placeCaveRimOres(world, bounds, chambers, noise, new SeededRandom(SeededRandom.derive(seed, SALT.rim)), placedCenters);
  placeStarterRing(world, bounds, noise, new SeededRandom(SeededRandom.derive(seed, SALT.starter)), placedCenters);
  placeRockRings(world, bounds, noise, new SeededRandom(SeededRandom.derive(seed, SALT.rings)), placedCenters);
}

function buildBounds(world: World): CampBounds {
  const width = world.mapInTiles.width;
  const maxRow = Math.min(world.mapInTiles.height - 1, campMaxRow());
  const top = new Int16Array(width).fill(-1);
  const bottom = new Int16Array(width).fill(-1);
  for (let gx = 0; gx < width; gx++) {
    for (let gy = 0; gy <= maxRow; gy++) {
      if (!isInCampMine(world, gx, gy)) continue;
      if (top[gx] === -1) top[gx] = gy;
      bottom[gx] = gy;
    }
  }
  return { width: width, maxRow: maxRow, shaft: shaftColumns(world), top: top, bottom: bottom };
}

function distFromShaft(bounds: CampBounds, gx: number) {
  if (gx < bounds.shaft.from) return bounds.shaft.from - 1 - gx;
  if (gx > bounds.shaft.to) return gx - (bounds.shaft.to + 1);
  return -1;
}

function columnAt(bounds: CampBounds, side: -1 | 1, dist: number) {
  const raw = side === -1 ? bounds.shaft.from - 1 - dist : bounds.shaft.to + 1 + dist;
  return AxiomMath.clamp(Math.round(raw), 0, bounds.width - 1);
}

function isCaveSafe(world: World, bounds: CampBounds, gx: number, gy: number) {
  const margin = CAMP_MAP.margin;
  if (!isInCampMine(world, gx, gy)) return false;
  if (distFromShaft(bounds, gx) < margin.caveShaft) return false;
  if (gy < margin.caveTop) return false;
  const type = world.getType(gx, gy);
  if (type === BlocksID.void || type === BlocksID.obsidian || type === BlocksID.crackedObsidian || type === BlocksID.reinforcedObsidian) return false;
  const wall = margin.caveWall;
  for (const offset of NEIGHBOURS) {
    if (!isInCampMine(world, gx + offset.x * wall, gy + offset.y * wall)) return false;
  }
  return true;
}

function isOreHost(world: World, bounds: CampBounds, gx: number, gy: number) {
  const margin = CAMP_MAP.margin;
  if (!isInCampMine(world, gx, gy)) return false;
  if (distFromShaft(bounds, gx) < margin.oreShaft) return false;
  if (gy < margin.oreTop) return false;
  const type = world.getType(gx, gy);
  return type === BlocksID.sandstone || type === BlocksID.stone || type === BlocksID.dirt;
}

function touchesAir(world: World, gx: number, gy: number) {
  return NEIGHBOURS.some((side) => world.getType(gx + side.x, gy + side.y) === BlocksID.air);
}

function carveCampCaves(world: World, bounds: CampBounds, noise: Noise, random: SeededRandom): Chamber[] {
  const cfg = CAMP_MAP.caves;
  const shiftCfg = cfg.trailShift;
  const chambers: Chamber[] = [];
  for (const side of SIDES) {
    const nearTrail = random.int(0, cfg.trailsPerSide - 1);
    for (let trail = 0; trail < cfg.trailsPerSide; trail++) {
      const depthBand = cfg.trailDepths[trail % cfg.trailDepths.length];
      const shiftRange = trail === nearTrail ? shiftCfg.near : shiftCfg.far;
      const baseShift = random.float(shiftRange.min, shiftRange.max);
      let previous: Chamber | null = null;
      for (let stageIndex = 0; stageIndex < cfg.stages.length; stageIndex++) {
        const stage = cfg.stages[stageIndex];
        const stageShift = baseShift * (shiftCfg.stageFactor[stageIndex] ?? 0);
        const chamber = placeChamber(world, bounds, noise, random, side, stageIndex, stage, depthBand, stageShift, chambers);
        if (chamber === null) continue;
        chambers.push(chamber);
        if (previous !== null) carveCorridor(world, bounds, noise, random, previous.center, chamber.center);
        previous = chamber;
      }
    }
  }
  return chambers;
}

function placeChamber(
  world: World,
  bounds: CampBounds,
  noise: Noise,
  random: SeededRandom,
  side: -1 | 1,
  stageIndex: number,
  stage: ChamberStage,
  depthBand: Range,
  distShift: number,
  existing: readonly Chamber[],
): Chamber | null {
  const margin = CAMP_MAP.margin;
  const maxDist = CAMP_MAP.caves.trailShift.maxDist;
  for (let attempt = 0; attempt < 18; attempt++) {
    const dist = Math.min(maxDist, random.float(stage.dist.min, stage.dist.max) + distShift);
    const gx = columnAt(bounds, side, dist);
    const colBottom = bounds.bottom[gx];
    if (colBottom < 0) continue;
    const minY = margin.caveTop + stage.ry.min + 2;
    const maxY = colBottom - margin.caveWall - stage.ry.min - 2;
    if (maxY <= minY + 2) continue;

    const bandMin = AxiomMath.lerp(minY, maxY, depthBand.min);
    const bandMax = AxiomMath.lerp(minY, maxY, depthBand.max);
    const gy = random.float(Math.min(bandMin, bandMax), Math.max(bandMin, bandMax));
    const maxAllowedRy = Math.min(gy - margin.caveTop - 1, colBottom - margin.caveWall - gy - 1);
    if (maxAllowedRy < 2.2) continue;

    const rx = random.float(stage.rx.min, stage.rx.max);
    const ry = Math.min(random.float(stage.ry.min, stage.ry.max), maxAllowedRy);
    const tooClose = existing.some((other) => {
      const dx = (other.center.x - gx) / (other.rx + rx + 5);
      const dy = (other.center.y - gy) / (other.ry + ry + 5);
      return dx * dx + dy * dy < 1;
    });
    if (tooClose) continue;

    const chamber: Chamber = { side: side, stage: stageIndex, center: { x: gx, y: gy }, rx: rx, ry: ry };
    const carved = carveOrganicOval(world, bounds, noise, chamber, random.float(-0.32, 0.32), SALT.caves + existing.length * 97);
    if (carved >= 14) return chamber;
  }
  return null;
}

function carveOrganicOval(world: World, bounds: CampBounds, noise: Noise, chamber: Chamber, angle: number, salt: number) {
  const cfg = CAMP_MAP.caves;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reachX = Math.ceil(chamber.rx * (1 + cfg.jag)) + 1;
  const reachY = Math.ceil(chamber.ry * (1 + cfg.jag)) + 1;
  let carved = 0;
  for (let gy = Math.floor(chamber.center.y) - reachY; gy <= Math.floor(chamber.center.y) + reachY; gy++) {
    for (let gx = Math.floor(chamber.center.x) - reachX; gx <= Math.floor(chamber.center.x) + reachX; gx++) {
      if (!isCaveSafe(world, bounds, gx, gy)) continue;
      const dx = gx + 0.5 - chamber.center.x;
      const dy = gy + 0.5 - chamber.center.y;
      const across = (cos * dx + sin * dy) / chamber.rx;
      const along = (cos * dy - sin * dx) / chamber.ry;
      const edge = 1 + cfg.jag * noise.simplex2D(gx * cfg.noiseFrequency + salt, gy * cfg.noiseFrequency);
      if (Math.hypot(across, along) > edge) continue;
      world.setTile(gx, gy, BlocksID.air);
      carved++;
    }
  }
  return carved;
}

function carveCorridor(world: World, bounds: CampBounds, noise: Noise, random: SeededRandom, from: Position2D, to: Position2D) {
  const cfg = CAMP_MAP.caves.corridor;
  const length = AxiomMath.distance2d(from, to);
  if (length < 4) return;
  const dirX = (to.x - from.x) / length;
  const dirY = (to.y - from.y) / length;
  const perpX = -dirY;
  const perpY = dirX;
  const hasPlug = random.next() >= cfg.openChance;
  const plugHalf = hasPlug ? random.float(cfg.plugLength.min, cfg.plugLength.max) / 2 : 0;
  const plugCenter = length * random.float(0.42, 0.58);
  const radius = random.float(cfg.radius.min, cfg.radius.max);
  const offset = random.float(0, 500);
  const steps = Math.ceil(length * 1.5);

  for (let step = 0; step <= steps; step++) {
    const along = (step / steps) * length;
    if (hasPlug && Math.abs(along - plugCenter) < plugHalf) continue;
    const t = step / steps;
    const envelope = Math.sin(t * Math.PI);
    const sway = envelope * cfg.wobble * noise.perlin1D(along * cfg.wobbleFrequency + offset);
    const cx = from.x + dirX * along + perpX * sway;
    const cy = from.y + dirY * along + perpY * sway;
    const reach = Math.ceil(radius);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const gx = Math.round(cx + dx);
        const gy = Math.round(cy + dy);
        if (isCaveSafe(world, bounds, gx, gy)) world.setTile(gx, gy, BlocksID.air);
      }
    }
  }
}

function placeCaveRimOres(
  world: World,
  bounds: CampBounds,
  chambers: readonly Chamber[],
  noise: Noise,
  random: SeededRandom,
  placedCenters: Position2D[],
) {
  const cfg = CAMP_MAP.caves;
  const rim = cfg.rim;
  let oreToggle = random.int(0, 1);

  for (const chamber of chambers) {
    const stage = cfg.stages[chamber.stage];
    const rimTiles = collectChamberRimTiles(world, bounds, chamber);
    if (rimTiles.length === 0) continue;

    const wanted = random.int(stage.rimNests.min, stage.rimNests.max);
    const picks: Position2D[] = [];
    for (let attempt = 0; picks.length < wanted && attempt < wanted * 12; attempt++) {
      const candidate = rimTiles[random.arrayIndex(rimTiles)];
      const tooClose = picks.some((picked) => AxiomMath.distance2d(picked, candidate) < rim.spacing);
      if (tooClose) continue;
      picks.push(candidate);
    }

    for (const seedTile of picks) {
      const block = oreToggle % 2 === 0 ? BlocksID.coal : BlocksID.iron;
      oreToggle++;
      const targetSize = random.int(stage.rimSize.min, stage.rimSize.max);
      const placed = growRimNest(world, bounds, noise, seedTile, targetSize, block, SALT.rim + oreToggle * 53);
      if (placed > 0) placedCenters.push(seedTile);
    }

    if (chamber.stage >= rim.fossilStage && random.next() < rim.fossilChance) {
      const spot = rimTiles[random.arrayIndex(rimTiles)];
      growRimNest(world, bounds, noise, spot, random.int(rim.fossilSize.min, rim.fossilSize.max), BlocksID.fossils, SALT.rim + oreToggle * 71);
    }
  }
}

function collectChamberRimTiles(world: World, bounds: CampBounds, chamber: Chamber): Position2D[] {
  const padX = Math.ceil(chamber.rx * 1.45) + 3;
  const padY = Math.ceil(chamber.ry * 1.45) + 3;
  const fromX = Math.max(0, Math.floor(chamber.center.x) - padX);
  const toX = Math.min(bounds.width - 1, Math.floor(chamber.center.x) + padX);
  const fromY = Math.max(CAMP_MAP.margin.oreTop, Math.floor(chamber.center.y) - padY);
  const toY = Math.min(bounds.maxRow, Math.floor(chamber.center.y) + padY);
  const tiles: Position2D[] = [];
  for (let gy = fromY; gy <= toY; gy++) {
    for (let gx = fromX; gx <= toX; gx++) {
      if (isOreHost(world, bounds, gx, gy) && touchesAir(world, gx, gy)) tiles.push({ x: gx, y: gy });
    }
  }
  return tiles;
}

// grows along the cave wall first so deposits hug the chamber rim like a geode
function growRimNest(world: World, bounds: CampBounds, noise: Noise, start: Position2D, targetSize: number, block: BlocksID, salt: number) {
  if (!isOreHost(world, bounds, start.x, start.y)) return 0;
  const rim = CAMP_MAP.caves.rim;
  const visited = new Set<number>();
  const frontier: { x: number; y: number; score: number }[] = [];
  const startKey = start.x + start.y * bounds.width;
  visited.add(startKey);
  frontier.push({ x: start.x, y: start.y, score: 0 });
  let placed = 0;

  while (placed < targetSize && frontier.length > 0) {
    let bestIndex = 0;
    for (let index = 1; index < frontier.length; index++) {
      if (frontier[index].score < frontier[bestIndex].score) bestIndex = index;
    }
    const current = frontier.splice(bestIndex, 1)[0];
    if (!isOreHost(world, bounds, current.x, current.y)) continue;
    world.setTile(current.x, current.y, block, world.getLook(current.x, current.y));
    placed++;

    for (const side of NEIGHBOURS) {
      const nx = current.x + side.x;
      const ny = current.y + side.y;
      if (nx < 0 || ny < 0 || nx >= bounds.width || ny > bounds.maxRow) continue;
      const key = nx + ny * bounds.width;
      if (visited.has(key) || !isOreHost(world, bounds, nx, ny)) continue;
      visited.add(key);
      const dist = AxiomMath.distance2d(start, { x: nx, y: ny });
      const wallBonus = touchesAir(world, nx, ny) ? 0 : rim.depthPenalty;
      const jitter = rim.noiseWeight * noise.simplex2D(nx * 0.35 + salt, ny * 0.35);
      frontier.push({ x: nx, y: ny, score: dist * 0.45 + wallBonus + jitter });
    }
  }
  return placed;
}

function placeStarterRing(world: World, bounds: CampBounds, noise: Noise, random: SeededRandom, placedCenters: Position2D[]) {
  const cfg = CAMP_MAP.starter;
  let saltIndex = 0;
  for (const side of SIDES) {
    const startWithCoal = random.next() < 0.5;
    for (let slot = 0; slot < cfg.perSide; slot++) {
      const isCoal = (slot % 2 === 0) === startWithCoal;
      const block = isCoal ? BlocksID.coal : BlocksID.iron;
      const bandFrom = slot / cfg.perSide;
      const bandTo = (slot + 1) / cfg.perSide;

      for (let attempt = 0; attempt < 24; attempt++) {
        const dist = random.float(cfg.dist.min, cfg.dist.max);
        const gx = columnAt(bounds, side, dist);
        const colBottom = bounds.bottom[gx];
        if (colBottom < 0) continue;
        const minY = CAMP_MAP.margin.oreTop + 3;
        const maxY = colBottom - 5;
        if (maxY <= minY + 4) continue;

        const gy = Math.round(AxiomMath.lerp(minY, maxY, random.float(bandFrom + 0.08, bandTo - 0.08)));
        if (!isOreHost(world, bounds, gx, gy)) continue;
        const tooClose = placedCenters.some((other) => AxiomMath.distance2d(other, { x: gx, y: gy }) < cfg.minGap);
        if (tooClose) continue;

        const targetSize = random.int(cfg.size.min, cfg.size.max);
        const placed = placeShapedDeposit(world, bounds, noise, random, { x: gx, y: gy }, targetSize, block, SALT.starter + saltIndex * 89);
        if (placed >= Math.floor(targetSize * 0.6)) {
          placedCenters.push({ x: gx, y: gy });
          saltIndex++;
          break;
        }
      }
    }
  }
}

function placeRockRings(world: World, bounds: CampBounds, noise: Noise, random: SeededRandom, placedCenters: Position2D[]) {
  let oreToggle = random.int(0, 1);
  for (const ring of CAMP_MAP.rings) {
    for (const side of SIDES) {
      let placedInRing = 0;
      for (let attempt = 0; placedInRing < ring.perSide && attempt < ring.perSide * 24; attempt++) {
        const dist = random.float(ring.dist.min, ring.dist.max);
        const gx = columnAt(bounds, side, dist);
        const colBottom = bounds.bottom[gx];
        if (colBottom < 0) continue;
        const minY = CAMP_MAP.margin.oreTop + 2;
        const maxY = colBottom - 3;
        if (maxY <= minY + 3) continue;

        const gy = random.int(minY, maxY);
        if (!isOreHost(world, bounds, gx, gy)) continue;
        const tooClose = placedCenters.some((other) => AxiomMath.distance2d(other, { x: gx, y: gy }) < ring.spacing);
        if (tooClose) continue;

        const block = oreToggle % 2 === 0 ? BlocksID.coal : BlocksID.iron;
        const targetSize = random.int(ring.size.min, ring.size.max);
        const placed = placeShapedDeposit(world, bounds, noise, random, { x: gx, y: gy }, targetSize, block, SALT.rings + oreToggle * 101);
        if (placed >= Math.floor(targetSize * 0.55)) {
          placedCenters.push({ x: gx, y: gy });
          placedInRing++;
          oreToggle++;
        }
      }
    }
  }
}

// scores candidate host tiles around the center and takes at most targetSize, giving a hard cap on deposit size
function placeShapedDeposit(
  world: World,
  bounds: CampBounds,
  noise: Noise,
  random: SeededRandom,
  center: Position2D,
  targetSize: number,
  block: BlocksID,
  salt: number,
) {
  const shape = block === BlocksID.coal ? CAMP_MAP.shapes.coal : CAMP_MAP.shapes.iron;
  const angle = random.float(-shape.maxAngle, shape.maxAngle);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const baseRadius = Math.sqrt(targetSize / Math.PI);
  const rx = Math.max(1.8, baseRadius * Math.sqrt(shape.aspect));
  const ry = Math.max(1.4, baseRadius / Math.sqrt(shape.aspect));
  const reach = Math.ceil(Math.max(rx, ry) * (1.45 + shape.jag)) + 1;
  const candidates: { x: number; y: number; metric: number }[] = [];

  for (let gy = Math.floor(center.y) - reach; gy <= Math.floor(center.y) + reach; gy++) {
    for (let gx = Math.floor(center.x) - reach; gx <= Math.floor(center.x) + reach; gx++) {
      if (!isOreHost(world, bounds, gx, gy)) continue;
      const dx = gx - center.x;
      const dy = gy - center.y;
      const across = (cos * dx + sin * dy) / rx;
      const along = (cos * dy - sin * dx) / ry;
      const warp = shape.jag * noise.simplex2D(gx * shape.frequency + salt + SALT.shape, gy * shape.frequency);
      const metric = Math.hypot(across, along) + warp;
      if (metric <= 1.35) candidates.push({ x: gx, y: gy, metric: metric });
    }
  }

  candidates.sort((first, second) => first.metric - second.metric);
  const limit = Math.min(targetSize, candidates.length);
  for (let index = 0; index < limit; index++) {
    const tile = candidates[index];
    world.setTile(tile.x, tile.y, block, world.getLook(tile.x, tile.y));
  }
  return limit;
}
