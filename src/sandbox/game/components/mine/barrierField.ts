import PragmaComponent from "@pragma/component";
import { Draw } from "@aurora/urp/draw/draw";
import AxiomMath from "@axiom/math";
import Easing from "@axiom/easing";
import Time from "@engine/time";
import { BlocksID } from "../../content/blocks";
import { SORT_ORDER } from "../../content/render";
import MagicBarrierMaterial from "../../gpu/magicBarrier";
import { WORLD } from "../../sceneData";
import Calendar, { atHour, type Alarm } from "../../systems/core/calendar";
import type { SaveIn, SaveOut } from "../../save/saveFile";
import BallPhysics from "../../systems/world/ballPhysics";
import Discovery from "../../systems/world/discovery";
import type { Hit } from "../../systems/world/terrain";
import Vfx from "../../systems/world/vfx";
import type World from "../../world/world";
import type Ball from "../dwarfs/ball";

const BARRIER = {
  // alpha < 255 routes the barrier rects to Aurora's see-through pass so they blend over rock
  tint: [255, 255, 255, 254] as RGBA,
  swellSeconds: 0.55,
  dissolveSeconds: 2.4,
  dissolveEnd: 1.16,
  pulseDecay: 3.5,
  impactWave: {
    life: 0.38,
    reachTiles: 2.8,
  },
  entry: {
    sparks: 10,
    sparkSpeed: [140, 380],
    sparkLife: [0.18, 0.36],
    emberLife: 0.35,
    emberRadius: { min: 4, max: 22 },
    flash: { seconds: 0.18, radius: 220, intensity: 1.5, color: [110, 195, 235, 255] as RGBA },
    waveStrength: 0.95,
    warpPulse: 0.55,
  },
  bounce: {
    sparks: 12,
    sparkSpeed: [240, 620],
    sparkSpread: 1.05,
    sparkLife: [0.16, 0.34],
    flash: { seconds: 0.14, radius: 200, intensity: 1.7, color: [255, 185, 85, 255] as RGBA },
    waveStrength: 1.1,
    warpPulse: 0.45,
    spread: AxiomMath.degToRad(22),
  },
  burnSparks: {
    interval: 0.035,
    count: 2,
    speed: [80, 240],
    life: [0.22, 0.45],
  },
  formFlash: { seconds: 0.25, intensity: 1.3, color: [255, 190, 95, 255] as RGBA },
};

interface WallTile {
  readonly gx: number;
  readonly gy: number;
  readonly edges: number;
}

interface VoxelRing {
  readonly tiles: WallTile[];
  readonly reveal: Position2D[];
  readonly inside: Set<number>;
  readonly wall: Set<number>;
}

interface WallWave {
  readonly x: number;
  readonly y: number;
  readonly strength: number;
  readonly entry: boolean;
  readonly life: number;
  age: number;
}

type BarrierPhase = "swelling" | "active" | "dissolving";

export interface BarrierFieldProps {
  radius: number;
  durationHours: number;
}

export default class BarrierField extends PragmaComponent {
  private readonly radius: number;
  private readonly durationHours: number;
  private readonly rings: VoxelRing[] = [];
  private readonly bodyIds: symbol[] = [];
  private readonly captured = new Set<Ball>();
  private readonly entering = new Set<Ball>();
  private readonly waves: WallWave[] = [];
  private centerTile: Position2D = { x: 0, y: 0 };
  private phase: BarrierPhase = "swelling";
  private elapsed = 0;
  private phaseTime = 0;
  private swellRadius = 1;
  private dissolve = 0;
  private pulse = 1;
  private burnSparkTimer = 0;
  private alarm: Alarm | undefined;
  // a loaded barrier stands whole at once and goes when it would have
  private loadedEnd: number | undefined;
  private captureOnFirstStep = false;
  declare private world: World;
  declare private physics: BallPhysics;
  declare private discovery: Discovery;
  declare private calendar: Calendar;
  declare private vfx: Vfx;

  constructor(internal: InternalPCProps, props: BarrierFieldProps) {
    super(internal);
    this.radius = Math.max(2, Math.round(props.radius));
    this.durationHours = props.durationHours;
  }

  awake(): void {
    this.world = this.scene.sharedData.require(WORLD);
    this.physics = this.scene.getSystem(BallPhysics);
    this.discovery = this.scene.getSystem(Discovery);
    this.calendar = this.scene.getSystem(Calendar);
    this.vfx = this.scene.getSystem(Vfx);
  }

  start(): void {
    const pos = this.actor.transform.getPosition();
    this.centerTile = this.world.worldToTile(pos);
    const tile = this.world.meta.tileInPixels;
    this.actor.transform.teleport((this.centerTile.x + 0.5) * tile, (this.centerTile.y + 0.5) * tile);

    this.rings.length = 0;
    for (let radius = 1; radius <= this.radius; radius++) {
      this.rings.push(buildVoxelRing(this.world, this.centerTile.x, this.centerTile.y, radius));
    }

    this.phaseTime = 0;
    this.dissolve = 0;
    this.pulse = 1;
    this.registerBodies();
    const loadedEnd = this.loadedEnd;
    this.loadedEnd = undefined;
    if (loadedEnd !== undefined) {
      this.phase = "active";
      this.swellRadius = this.radius;
      this.captureOnFirstStep = true;
      this.alarm = this.calendar.alarm(atHour(loadedEnd), () => this.beginDissolve());
      return;
    }
    this.phase = "swelling";
    this.swellRadius = 1;
    this.revealRing(1);
    this.alarm = this.calendar.alarm({ after: this.durationHours }, () => this.beginDissolve());
  }

  // one already dissolving is gone in a moment, it isn't saved
  public get isLasting() {
    return this.phase !== "dissolving" && this.alarm?.at !== undefined;
  }

  public save(out: SaveOut) {
    out.point(this.actor.transform.getPosition());
    out.u16(this.radius);
    out.f64(this.durationHours);
    out.f64(this.alarm?.at as number);
  }

  public static read(saved: SaveIn) {
    return { position: saved.point(), radius: saved.u16(), durationHours: saved.f64() };
  }

  public load(saved: SaveIn) {
    this.loadedEnd = saved.f64();
  }

  destroy(): void {
    this.alarm?.cancel();
    this.alarm = undefined;
    MagicBarrierMaterial.removeWarp(this.actor.ID);
    this.unregisterBodies();
    this.captured.clear();
    this.entering.clear();
  }

  update(): void {
    const rawDelta = Time.getRawDeltaTime();
    const delta = Time.getDeltaTime();
    this.elapsed += rawDelta;
    this.pulse = Math.max(0, this.pulse - BARRIER.pulseDecay * rawDelta);
    this.updateWaves(rawDelta);

    if (this.phase === "swelling") {
      this.phaseTime += rawDelta;
      const progress = AxiomMath.clamp(this.phaseTime / BARRIER.swellSeconds, 0, 1);
      const eased = Easing.easeOutCubic(progress);
      const nextRadius = Math.max(1, Math.min(this.radius, Math.round(AxiomMath.lerp(1, this.radius, eased))));
      if (nextRadius !== this.swellRadius) {
        this.swellRadius = nextRadius;
        this.pulse = Math.max(this.pulse, 0.55);
        this.revealRing(nextRadius);
      }
      if (progress >= 1) {
        this.phase = "active";
        this.phaseTime = 0;
        this.pulse = 1;
        this.captureExistingBalls();
        this.onFullyFormed();
      }
      this.syncWarp();
      return;
    }

    if (this.phase === "dissolving") {
      this.phaseTime += rawDelta;
      const progress = AxiomMath.clamp(this.phaseTime / BARRIER.dissolveSeconds, 0, 1);
      this.dissolve = progress * BARRIER.dissolveEnd;
      this.emitBurnSparks(rawDelta);
      if (progress >= 1) {
        this.actor.selfDestroy();
        return;
      }
      this.syncWarp();
      return;
    }

    this.syncWarp();
    if (delta === 0) return;
  }

  private syncWarp() {
    const radius = this.phase === "swelling" ? this.swellRadius : this.radius;
    const state = this.phase === "dissolving" ? this.dissolve : -this.pulse;
    const latest = this.waves[this.waves.length - 1];
    let hit: { x: number; y: number; progress: number; entry: boolean } | undefined;
    if (latest) {
      const tile = this.world.meta.tileInPixels;
      const centerX = (this.centerTile.x + 0.5) * tile;
      const centerY = (this.centerTile.y + 0.5) * tile;
      const radiusPx = (radius + 0.5) * tile;
      hit = {
        x: (latest.x - centerX) / radiusPx,
        y: (latest.y - centerY) / radiusPx,
        progress: AxiomMath.clamp(latest.age / latest.life, 0, 1),
        entry: latest.entry,
      };
    }
    MagicBarrierMaterial.setWarp(this.actor.ID, {
      cx: this.centerTile.x,
      cy: this.centerTile.y,
      radius: radius,
      state: state,
      hit: hit,
    });
  }

  fixedUpdate(): void {
    if (this.phase !== "active") return;
    const full = this.fullRing;
    if (!full) return;
    if (this.captureOnFirstStep) {
      this.captureOnFirstStep = false;
      this.captureLoadedBalls(full);
    }

    for (const ball of this.captured) {
      if (!ball.actor.scene) this.captured.delete(ball);
    }
    for (const ball of this.entering) {
      if (!ball.actor.scene) this.entering.delete(ball);
    }

    for (const ball of this.physics.all) {
      const pos = ball.actor.transform.getPosition();
      const tile = this.world.worldToTile(pos);
      const index = this.world.tileIndex(tile.x, tile.y);
      const inInside = index !== -1 && full.inside.has(index);
      const inWall = index !== -1 && full.wall.has(index);

      if (this.captured.has(ball)) {
        if (!inInside && !inWall) this.captured.delete(ball);
        continue;
      }

      if (inWall) {
        if (!this.entering.has(ball)) {
          this.entering.add(ball);
          this.onBallEnter(pos);
        }
        continue;
      }

      if (inInside) {
        if (!this.entering.has(ball)) this.onBallEnter(pos);
        this.entering.delete(ball);
        this.captured.add(ball);
        continue;
      }

      this.entering.delete(ball);
    }
  }

  render(): void {
    const ring = this.currentRing;
    if (!ring) return;
    const tile = this.world.meta.tileInPixels;
    const z = SORT_ORDER.barrier;

    for (const block of ring.tiles) {
      const blockX = (block.gx + 0.5) * tile;
      const blockY = (block.gy + 0.5) * tile;
      const localPulse = Math.min(1.4, this.pulse + this.wavePulseAt(blockX, blockY, tile));
      const params = MagicBarrierMaterial.material.pack({
        time: this.elapsed,
        dissolve: this.dissolve,
        pulse: localPulse,
        edges: block.edges,
      });
      Draw.rect({
        position: { x: block.gx * tile, y: block.gy * tile, z: z },
        size: { width: tile, height: tile },
        color: BARRIER.tint,
        material: MagicBarrierMaterial.material,
        params: params,
      });
    }
  }

  private get fullRing(): VoxelRing | undefined {
    return this.rings[this.rings.length - 1];
  }

  private get currentRing(): VoxelRing | undefined {
    if (this.rings.length === 0) return undefined;
    if (this.phase === "swelling") return this.rings[this.swellRadius - 1];
    return this.fullRing;
  }

  private registerBodies() {
    const full = this.fullRing;
    if (!full) return;
    const strips = mergeWallStrips(full.tiles, this.world.meta.tileInPixels);
    for (const rect of strips) {
      const id = Symbol("magic-barrier");
      this.bodyIds.push(id);
      this.physics.registerBody({
        id: id,
        rect: rect,
        kind: "Magic barrier", // telemetry: body kind
        bounceSpread: BARRIER.bounce.spread,
        shouldBlock: (ball) => this.phase === "active" && this.captured.has(ball),
        onHit: (_ball, hit) => {
          this.onBallBounce(hit);
          return false;
        },
      });
    }
  }

  private unregisterBodies() {
    for (const id of this.bodyIds) this.physics.unregisterBody(id);
    this.bodyIds.length = 0;
  }

  private captureExistingBalls() {
    const full = this.fullRing;
    if (!full) return;
    for (const ball of this.physics.all) {
      const tile = this.world.worldToTile(ball.actor.transform.getPosition());
      const index = this.world.tileIndex(tile.x, tile.y);
      if (index !== -1 && full.inside.has(index)) this.captured.add(ball);
    }
  }

  // silent: loaded balls already inside stay trapped without firing entry VFX or escaping through the wall
  private captureLoadedBalls(full: VoxelRing) {
    const center = this.actor.transform.getPosition();
    for (const ball of this.physics.all) {
      const pos = ball.actor.transform.getPosition();
      const tile = this.world.worldToTile(pos);
      const index = this.world.tileIndex(tile.x, tile.y);
      if (index === -1) continue;
      if (full.inside.has(index)) {
        this.captured.add(ball);
        continue;
      }
      if (!full.wall.has(index)) continue;
      const outward = (pos.x - center.x) * ball.velocity.x + (pos.y - center.y) * ball.velocity.y;
      if (outward > 0) this.captured.add(ball);
      else this.entering.add(ball);
    }
  }

  private revealRing(radius: number) {
    const ring = this.rings[radius - 1];
    if (!ring || ring.reveal.length === 0) return;
    this.discovery.revealTiles(ring.reveal);
  }

  private onFullyFormed() {
    const center = this.actor.transform.getPosition();
    this.vfx.flash({
      x: center.x,
      y: center.y,
      seconds: BARRIER.formFlash.seconds,
      radius: (this.radius + 2) * this.world.meta.tileInPixels,
      intensity: BARRIER.formFlash.intensity,
      color: BARRIER.formFlash.color,
      occluded: false,
    });
  }

  private beginDissolve() {
    if (this.phase === "dissolving") return;
    this.phase = "dissolving";
    this.phaseTime = 0;
    this.unregisterBodies();
    this.captured.clear();
    this.entering.clear();
  }

  private onBallEnter(position: Position2D) {
    const cfg = BARRIER.entry;
    this.pulse = Math.max(this.pulse, cfg.warpPulse);
    this.waves.push({
      x: position.x,
      y: position.y,
      strength: cfg.waveStrength,
      entry: true,
      life: BARRIER.impactWave.life,
      age: 0,
    });
    this.vfx.ember({
      x: position.x,
      y: position.y,
      life: cfg.emberLife,
      minRadius: cfg.emberRadius.min,
      maxRadius: cfg.emberRadius.max,
      maxAlpha: 165,
      style: "pilot",
    });
    for (let spark = 0; spark < cfg.sparks; spark++) {
      const angle = AxiomMath.randomFloat(0, Math.PI * 2);
      const speed = AxiomMath.randomFloat(cfg.sparkSpeed[0], cfg.sparkSpeed[1]);
      this.vfx.spark({
        x: position.x,
        y: position.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: AxiomMath.randomFloat(cfg.sparkLife[0], cfg.sparkLife[1]),
        strength: 0.9,
        style: "pilot",
      });
    }
    this.vfx.flash({
      x: position.x,
      y: position.y,
      seconds: cfg.flash.seconds,
      radius: cfg.flash.radius,
      intensity: cfg.flash.intensity,
      color: cfg.flash.color,
      occluded: true,
    });
  }

  private onBallBounce(hit: Hit) {
    const cfg = BARRIER.bounce;
    this.pulse = Math.max(this.pulse, cfg.warpPulse);
    this.waves.push({
      x: hit.point.x,
      y: hit.point.y,
      strength: cfg.waveStrength,
      entry: false,
      life: BARRIER.impactWave.life,
      age: 0,
    });
    const normalAngle = Math.atan2(hit.normal.y, hit.normal.x);
    for (let spark = 0; spark < cfg.sparks; spark++) {
      const angle = normalAngle + AxiomMath.randomFloat(-cfg.sparkSpread, cfg.sparkSpread);
      const speed = AxiomMath.randomFloat(cfg.sparkSpeed[0], cfg.sparkSpeed[1]);
      this.vfx.spark({
        x: hit.point.x,
        y: hit.point.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: AxiomMath.randomFloat(cfg.sparkLife[0], cfg.sparkLife[1]),
        strength: 1,
        style: "pick",
      });
    }
    this.vfx.flash({
      x: hit.point.x,
      y: hit.point.y,
      seconds: cfg.flash.seconds,
      radius: cfg.flash.radius,
      intensity: cfg.flash.intensity,
      color: cfg.flash.color,
      occluded: true,
    });
  }

  private wavePulseAt(x: number, y: number, tile: number) {
    if (this.waves.length === 0) return 0;
    const maxDist = BARRIER.impactWave.reachTiles * tile;
    let total = 0;
    for (const wave of this.waves) {
      const progress = AxiomMath.clamp(wave.age / wave.life, 0, 1);
      const front = Easing.easeOutCubic(progress) * maxDist;
      const dist = Math.hypot(x - wave.x, y - wave.y);
      const falloff = 1 - AxiomMath.clamp(Math.abs(dist - front) / (tile * 1.4), 0, 1);
      const near = 1 - AxiomMath.clamp(dist / (tile * 1.6), 0, 1);
      const envelope = 1 - progress;
      total += Math.max(falloff * 0.85, near) * envelope * wave.strength;
    }
    return total;
  }

  private updateWaves(delta: number) {
    for (let index = this.waves.length - 1; index >= 0; index--) {
      this.waves[index].age += delta;
      if (this.waves[index].age >= this.waves[index].life) this.waves.splice(index, 1);
    }
  }

  private emitBurnSparks(delta: number) {
    const full = this.fullRing;
    if (!full || full.tiles.length === 0) return;
    this.burnSparkTimer += delta;
    if (this.burnSparkTimer < BARRIER.burnSparks.interval) return;
    this.burnSparkTimer -= BARRIER.burnSparks.interval;
    const tile = this.world.meta.tileInPixels;
    for (let count = 0; count < BARRIER.burnSparks.count; count++) {
      const pick = full.tiles[AxiomMath.randomInt(0, full.tiles.length - 1)];
      const x = (pick.gx + Math.random()) * tile;
      const y = (pick.gy + Math.random()) * tile;
      const angle = AxiomMath.randomFloat(-Math.PI * 0.85, -Math.PI * 0.15);
      const speed = AxiomMath.randomFloat(BARRIER.burnSparks.speed[0], BARRIER.burnSparks.speed[1]);
      this.vfx.spark({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: AxiomMath.randomFloat(BARRIER.burnSparks.life[0], BARRIER.burnSparks.life[1]),
        strength: 0.9,
        style: "flare",
      });
    }
  }
}

function isObsidian(type: BlocksID) {
  return (
    type === BlocksID.obsidian ||
    type === BlocksID.reinforcedObsidian ||
    type === BlocksID.crackedObsidian ||
    type === BlocksID.void
  );
}

function findSeedTile(world: World, cx: number, cy: number): Position2D | undefined {
  if (!isObsidian(world.getType(cx, cy))) return { x: cx, y: cy };
  for (let dist = 1; dist <= 2; dist++) {
    for (let dy = -dist; dy <= dist; dy++) {
      for (let dx = -dist; dx <= dist; dx++) {
        if (!isObsidian(world.getType(cx + dx, cy + dy))) return { x: cx + dx, y: cy + dy };
      }
    }
  }
  return undefined;
}

function buildVoxelRing(world: World, cx: number, cy: number, radius: number): VoxelRing {
  const inside = new Set<number>();
  const wall = new Set<number>();
  const reveal: Position2D[] = [];
  const wallCoords: Position2D[] = [];
  const seed = findSeedTile(world, cx, cy);
  if (!seed) return { tiles: [], reveal: [], inside: inside, wall: wall };

  const radiusSq = radius * radius;
  const seedIndex = world.tileIndex(seed.x, seed.y);
  if (seedIndex !== -1) {
    inside.add(seedIndex);
    reveal.push(seed);
  }

  // 4-connected flood fill inside the circle, stopped by obsidian
  const queue: Position2D[] = [seed];
  let head = 0;
  const dirs = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];
  while (head < queue.length) {
    const cur = queue[head++];
    for (const dir of dirs) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      const rx = nx - cx;
      const ry = ny - cy;
      if (rx * rx + ry * ry > radiusSq) continue;
      const index = world.tileIndex(nx, ny);
      if (index === -1 || inside.has(index)) continue;
      if (isObsidian(world.getType(nx, ny))) continue;
      inside.add(index);
      const next = { x: nx, y: ny };
      reveal.push(next);
      queue.push(next);
    }
  }

  const reach = radius + 1;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      const index = world.tileIndex(gx, gy);
      if (index === -1 || inside.has(index)) continue;
      if (isObsidian(world.getType(gx, gy))) continue;
      if (hasInsideNeighbour8(world, inside, gx, gy)) {
        wall.add(index);
        const coord = { x: gx, y: gy };
        wallCoords.push(coord);
        reveal.push(coord);
      }
    }
  }

  const tiles: WallTile[] = [];
  for (const coord of wallCoords) {
    const edges = computeEdgeMask(world, inside, wall, coord.x, coord.y);
    tiles.push({ gx: coord.x, gy: coord.y, edges: edges });
  }
  return { tiles: tiles, reveal: reveal, inside: inside, wall: wall };
}

function hasInsideNeighbour8(world: World, inside: Set<number>, gx: number, gy: number) {
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (ox === 0 && oy === 0) continue;
      const index = world.tileIndex(gx + ox, gy + oy);
      if (index !== -1 && inside.has(index)) return true;
    }
  }
  return false;
}

// bits 0..3: outer exposed sides (T, R, B, L); bits 4..7: inner exposed sides (T, R, B, L)
function computeEdgeMask(world: World, inside: Set<number>, wall: Set<number>, gx: number, gy: number) {
  let mask = 0;
  const dirs = [
    { dx: 0, dy: -1, bit: 0 },
    { dx: 1, dy: 0, bit: 1 },
    { dx: 0, dy: 1, bit: 2 },
    { dx: -1, dy: 0, bit: 3 },
  ];
  for (const dir of dirs) {
    const index = world.tileIndex(gx + dir.dx, gy + dir.dy);
    if (index !== -1 && wall.has(index)) continue;
    if (index !== -1 && inside.has(index)) mask |= 1 << (dir.bit + 4);
    else mask |= 1 << dir.bit;
  }
  return mask;
}

// merge consecutive horizontal runs, then vertical runs on remaining tiles so balls never snag on seams
function mergeWallStrips(tiles: readonly WallTile[], tileSize: number): Rect[] {
  const byRow = new Map<number, number[]>();
  for (const block of tiles) {
    let row = byRow.get(block.gy);
    if (!row) {
      row = [];
      byRow.set(block.gy, row);
    }
    row.push(block.gx);
  }

  const rects: Rect[] = [];
  const singles: Position2D[] = [];

  for (const [gy, xs] of byRow) {
    xs.sort((a, b) => a - b);
    let start = xs[0];
    let end = xs[0];
    for (let index = 1; index <= xs.length; index++) {
      if (index < xs.length && xs[index] === end + 1) {
        end = xs[index];
        continue;
      }
      if (end > start) {
        const count = end - start + 1;
        rects.push({
          x: (start + count / 2) * tileSize,
          y: (gy + 0.5) * tileSize,
          w: count * tileSize,
          h: tileSize,
          rotation: 0,
        });
      } else {
        singles.push({ x: start, y: gy });
      }
      if (index < xs.length) {
        start = xs[index];
        end = xs[index];
      }
    }
  }

  const byCol = new Map<number, number[]>();
  for (const point of singles) {
    let col = byCol.get(point.x);
    if (!col) {
      col = [];
      byCol.set(point.x, col);
    }
    col.push(point.y);
  }

  for (const [gx, ys] of byCol) {
    ys.sort((a, b) => a - b);
    let start = ys[0];
    let end = ys[0];
    for (let index = 1; index <= ys.length; index++) {
      if (index < ys.length && ys[index] === end + 1) {
        end = ys[index];
        continue;
      }
      const count = end - start + 1;
      rects.push({
        x: (gx + 0.5) * tileSize,
        y: (start + count / 2) * tileSize,
        w: tileSize,
        h: count * tileSize,
        rotation: 0,
      });
      if (index < ys.length) {
        start = ys[index];
        end = ys[index];
      }
    }
  }

  return rects;
}
