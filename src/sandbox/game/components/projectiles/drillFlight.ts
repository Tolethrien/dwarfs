import PragmaComponent from "@pragma/component";
import { Draw } from "@aurora/urp/draw/draw";
import AxiomMath from "@axiom/math";
import Grid from "@axiom/grid";
import Time from "@engine/time";
import { BlocksID } from "../../content/blocks";
import { SORT_ORDER } from "../../content/render";
import BallPhysics from "../../systems/world/ballPhysics";
import Discovery from "../../systems/world/discovery";
import Terrain from "../../systems/world/terrain";
import Vfx from "../../systems/world/vfx";
import type { SaveIn, SaveOut } from "../../save/saveFile";

const DRILL = {
  stepTiles: 0.4,
  tipOffset: 30,
  body: {
    length: 50,
    width: 58,
    offset: -10,
    color: [120, 130, 145, 255] as RGBA,
    outline: [32, 36, 44, 255] as RGBA,
    outlineWidth: 4,
  },
  bit: {
    length: 28,
    width: 34,
    offset: 26,
    color: [235, 175, 55, 255] as RGBA,
    outline: [32, 36, 44, 255] as RGBA,
    outlineWidth: 3,
  },
  jitter: { speed: 48, amount: 3 },
  sparks: {
    carveCount: [3, 6],
    finishCount: 14,
    speed: [260, 680],
    spread: 1.1,
    life: [0.16, 0.34],
  },
  finishFlash: { seconds: 0.16, radius: 220, intensity: 1.8, color: [255, 200, 110, 255] as RGBA },
};

export interface DrillFlightProps {
  direction: Position2D;
  speed: number;
  duration: number;
  carveRadius: number;
  stopRadius: number;
  revealRadius: number;
  passThrough: Box | null;
}

export default class DrillFlight extends PragmaComponent {
  private readonly direction: Position2D;
  private readonly angle: number;
  private readonly speed: number;
  private readonly carveRadius: number;
  private readonly stopRadius: number;
  private readonly revealRadius: number;
  private readonly passThrough: Box | null;
  private remaining: number;
  private elapsed = 0;
  private lastTile = -1;
  declare private terrain: Terrain;
  declare private physics: BallPhysics;
  declare private discovery: Discovery;
  declare private vfx: Vfx;

  constructor(internal: InternalPCProps, props: DrillFlightProps) {
    super(internal);
    const length = Math.hypot(props.direction.x, props.direction.y) || 1;
    this.direction = { x: props.direction.x / length, y: props.direction.y / length };
    this.angle = Math.atan2(this.direction.y, this.direction.x);
    this.speed = props.speed;
    this.remaining = props.duration;
    this.carveRadius = props.carveRadius;
    this.stopRadius = props.stopRadius;
    this.revealRadius = props.revealRadius;
    this.passThrough = props.passThrough;
  }

  awake(): void {
    this.terrain = this.scene.getSystem(Terrain);
    this.physics = this.scene.getSystem(BallPhysics);
    this.discovery = this.scene.getSystem(Discovery);
    this.vfx = this.scene.getSystem(Vfx);
  }

  start(): void {
    this.actor.transform.setRotation(this.angle);
    this.revealHere();
  }

  // the direction and its numbers are the driller's own, given again when it's made
  public save(out: SaveOut) {
    out.point(this.actor.transform.getPosition());
    out.point(this.direction);
    out.maybe(this.passThrough, (box) => out.box(box));
    out.f64(this.remaining);
    out.f64(this.elapsed);
  }

  public static read(saved: SaveIn) {
    return {
      position: saved.point(),
      direction: saved.point(),
      passThrough: saved.maybe(() => saved.box()) ?? null,
    };
  }

  public load(saved: SaveIn) {
    this.remaining = saved.f64();
    this.elapsed = saved.f64();
  }

  update(): void {
    this.elapsed += Time.getDeltaTime();
  }

  fixedUpdate(): void {
    const delta = Time.getFixedDeltaTime();
    if (delta === 0) return;

    this.remaining -= delta;
    if (this.remaining <= 0) {
      this.finish(this.actor.transform.getPosition());
      return;
    }

    const dx = this.direction.x * this.speed * delta;
    const dy = this.direction.y * this.speed * delta;
    const distance = Math.hypot(dx, dy);
    const origin = this.actor.transform.getPosition();
    const maxStep = this.terrain.tile * DRILL.stepTiles;
    const steps = Math.max(1, Math.ceil(distance / maxStep));

    let prevX = origin.x;
    let prevY = origin.y;
    let carved = false;

    for (let step = 1; step <= steps; step++) {
      const fraction = step / steps;
      const sampleX = origin.x + dx * fraction;
      const sampleY = origin.y + dy * fraction;
      const tipX = sampleX + this.direction.x * DRILL.tipOffset;
      const tipY = sampleY + this.direction.y * DRILL.tipOffset;

      if (this.hitsIndestructible(tipX, tipY)) {
        this.actor.transform.translate(prevX - origin.x, prevY - origin.y);
        this.finish({ x: tipX, y: tipY });
        return;
      }
      if (this.carveAt(tipX, tipY)) carved = true;
      prevX = sampleX;
      prevY = sampleY;
    }

    this.actor.transform.translate(dx, dy);
    this.revealHere();
    if (carved) {
      const pos = this.actor.transform.getPosition();
      const count = AxiomMath.randomInt(DRILL.sparks.carveCount[0], DRILL.sparks.carveCount[1]);
      this.emitSparks(pos.x + this.direction.x * DRILL.tipOffset, pos.y + this.direction.y * DRILL.tipOffset, count);
    }
  }

  render(): void {
    const pos = this.actor.transform.getRenderPosition();
    const jitter = Math.sin(this.elapsed * DRILL.jitter.speed) * DRILL.jitter.amount;
    const perpX = -this.direction.y;
    const perpY = this.direction.x;

    const bodyX = pos.x + this.direction.x * DRILL.body.offset + perpX * jitter;
    const bodyY = pos.y + this.direction.y * DRILL.body.offset + perpY * jitter;
    Draw.rect({
      position: { x: bodyX - DRILL.body.length / 2, y: bodyY - DRILL.body.width / 2, z: SORT_ORDER.dwarfs },
      size: { width: DRILL.body.length, height: DRILL.body.width },
      rotation: this.angle,
      color: DRILL.body.color,
      outline: { width: DRILL.body.outlineWidth, color: DRILL.body.outline },
    });

    const bitX = pos.x + this.direction.x * DRILL.bit.offset + perpX * jitter;
    const bitY = pos.y + this.direction.y * DRILL.bit.offset + perpY * jitter;
    Draw.rect({
      position: { x: bitX - DRILL.bit.length / 2, y: bitY - DRILL.bit.width / 2, z: SORT_ORDER.dwarfs },
      size: { width: DRILL.bit.length, height: DRILL.bit.width },
      rotation: this.angle,
      color: DRILL.bit.color,
      outline: { width: DRILL.bit.outlineWidth, color: DRILL.bit.outline },
    });
  }

  private hitsIndestructible(x: number, y: number) {
    const tile = this.terrain.tile;
    const radius = this.stopRadius * tile;
    const fromX = Math.floor((x - radius) / tile);
    const toX = Math.floor((x + radius) / tile);
    const fromY = Math.floor((y - radius) / tile);
    const toY = Math.floor((y + radius) / tile);

    for (let gy = fromY; gy <= toY; gy++) {
      for (let gx = fromX; gx <= toX; gx++) {
        if (this.inPassThrough(gx, gy)) continue;
        const nearX = AxiomMath.clamp(x, gx * tile, (gx + 1) * tile);
        const nearY = AxiomMath.clamp(y, gy * tile, (gy + 1) * tile);
        if (Math.hypot(nearX - x, nearY - y) > radius) continue;
        if (this.terrain.world.getType(gx, gy) === BlocksID.structure) continue;
        if (this.terrain.isIndestructible(gx, gy)) return true;
      }
    }
    return false;
  }

  private carveAt(x: number, y: number) {
    const tile = this.terrain.tile;
    const radius = this.carveRadius * tile;
    const fromX = Math.floor((x - radius) / tile);
    const toX = Math.floor((x + radius) / tile);
    const fromY = Math.floor((y - radius) / tile);
    const toY = Math.floor((y + radius) / tile);
    let carved = false;

    for (let gy = fromY; gy <= toY; gy++) {
      for (let gx = fromX; gx <= toX; gx++) {
        if (this.inPassThrough(gx, gy)) continue;
        const centerX = (gx + 0.5) * tile;
        const centerY = (gy + 0.5) * tile;
        if (Math.hypot(centerX - x, centerY - y) > radius + tile * 0.35) continue;
        if (!this.terrain.isSolid(gx, gy) || this.terrain.isIndestructible(gx, gy)) continue;
        this.terrain.clear(gx, gy);
        carved = true;
      }
    }
    if (this.physics.drillBodies({ x: x, y: y }, radius)) carved = true;
    return carved;
  }

  private inPassThrough(gx: number, gy: number) {
    return this.passThrough !== null && Grid.isTileInBox(this.passThrough, { x: gx, y: gy });
  }

  private revealHere() {
    const pos = this.actor.transform.getPosition();
    const tile = this.terrain.worldToTile(pos);
    const index = this.terrain.world.tileIndex(tile.x, tile.y);
    if (index === this.lastTile) return;
    this.lastTile = index;
    this.discovery.revealAround(pos, this.revealRadius);
  }

  private emitSparks(x: number, y: number, count: number) {
    const backAngle = this.angle + Math.PI;
    for (let spark = 0; spark < count; spark++) {
      const angle = backAngle + AxiomMath.randomFloat(-DRILL.sparks.spread, DRILL.sparks.spread);
      const speed = AxiomMath.randomFloat(DRILL.sparks.speed[0], DRILL.sparks.speed[1]);
      this.vfx.spark({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: AxiomMath.randomFloat(DRILL.sparks.life[0], DRILL.sparks.life[1]),
        strength: 1,
        style: "pick",
      });
    }
  }

  private finish(at: Position2D) {
    this.emitSparks(at.x, at.y, DRILL.sparks.finishCount);
    this.vfx.flash({
      x: at.x,
      y: at.y,
      seconds: DRILL.finishFlash.seconds,
      radius: DRILL.finishFlash.radius,
      intensity: DRILL.finishFlash.intensity,
      color: DRILL.finishFlash.color,
      occluded: true,
    });
    this.actor.selfDestroy();
  }
}
