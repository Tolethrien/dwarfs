import PragmaComponent from "@pragma/component";
import { Draw } from "@aurora/urp/draw/draw";
import type { MaterialParams } from "@aurora/urp/draw/drawTypes";
import AxiomColor from "@axiom/color";
import AxiomMath from "@axiom/math";
import Grid from "@axiom/grid";
import Time from "@engine/time";
import { BlocksID } from "../../content/blocks";
import { SORT_ORDER } from "../../content/render";
import Glow from "../../gpu/glow";
import Discovery from "../../systems/world/discovery";
import type { Pilotable } from "../../systems/mine/pilotMode";
import Terrain from "../../systems/world/terrain";
import Vfx from "../../systems/world/vfx";

export type PilotEndReason = "impact" | "manual" | "timeout";

const PILOT = {
  stepTiles: 0.35,
  body: {
    length: 44,
    width: 18,
    color: [145, 225, 255, 255] as RGBA,
    warningColor: [255, 110, 90, 255] as RGBA,
    outline: [24, 38, 56, 255] as RGBA,
    outlineWidth: 3,
  },
  wing: {
    length: 14,
    width: 38,
    offset: -8,
    color: [75, 165, 235, 255] as RGBA,
    outline: [24, 38, 56, 255] as RGBA,
    outlineWidth: 3,
  },
  nose: {
    offset: 18,
    radius: 7,
    color: [230, 250, 255, 255] as RGBA,
    intensity: 6,
  },
  trail: {
    interval: 0.02,
    offset: -22,
    life: 0.38,
    radius: { min: 2, max: 9 },
    maxAlpha: 210,
  },
  blink: { minHz: 4, maxHz: 18 },
};

export interface PilotFlightProps {
  direction: Position2D;
  speed: number;
  turnRate: number;
  duration: number;
  warningSeconds: number;
  hitRadius: number;
  revealRadius: number;
  passThrough: Box | null;
  onEnd?: (position: Position2D, reason: PilotEndReason) => void;
}

export default class PilotFlight extends PragmaComponent {
  private readonly speed: number;
  private readonly turnRate: number;
  private readonly warningSeconds: number;
  private readonly hitRadius: number;
  private readonly revealRadius: number;
  private readonly passThrough: Box | null;
  private readonly onEnd: PilotFlightProps["onEnd"];
  private angle: number;
  private turn: -1 | 0 | 1 = 0;
  private remaining: number;
  private alive = true;
  private trailTimer = 0;
  private blinkPhase = 0;
  private lastTile = -1;
  declare private terrain: Terrain;
  declare private discovery: Discovery;
  declare private vfx: Vfx;
  declare private noseGlow: MaterialParams;

  constructor(internal: InternalPCProps, props: PilotFlightProps) {
    super(internal);
    this.angle = Math.atan2(props.direction.y, props.direction.x);
    this.speed = props.speed;
    this.turnRate = props.turnRate;
    this.remaining = props.duration;
    this.warningSeconds = props.warningSeconds;
    this.hitRadius = props.hitRadius;
    this.revealRadius = props.revealRadius;
    this.passThrough = props.passThrough;
    this.onEnd = props.onEnd;
  }

  awake(): void {
    this.terrain = this.scene.getSystem(Terrain);
    this.discovery = this.scene.getSystem(Discovery);
    this.vfx = this.scene.getSystem(Vfx);
    this.noseGlow = Glow.material.pack({ intensity: PILOT.nose.intensity });
  }

  start(): void {
    this.actor.transform.setRotation(this.angle);
    this.revealHere();
  }

  public asPilotable(name: string): Pilotable {
    return {
      isActive: () => this.alive,
      position: () => this.actor.transform.getPosition(),
      label: () => `${name} · A/D steer · Space end · ${Math.max(this.remaining, 0).toFixed(1)}s`,
      setTurn: (turn) => (this.turn = turn),
      trigger: () => this.end("manual"),
    };
  }

  fixedUpdate(): void {
    if (!this.alive) return;
    const delta = Time.getFixedDeltaTime();
    if (delta === 0) return;

    this.remaining -= delta;
    if (this.remaining <= 0) {
      this.end("timeout");
      return;
    }

    if (this.remaining < this.warningSeconds) {
      const urgency = 1 - this.remaining / this.warningSeconds;
      const hz = AxiomMath.lerp(PILOT.blink.minHz, PILOT.blink.maxHz, urgency);
      this.blinkPhase += delta * hz * Math.PI * 2;
    }

    this.angle += this.turn * this.turnRate * delta;
    const dirX = Math.cos(this.angle);
    const dirY = Math.sin(this.angle);
    const dx = dirX * this.speed * delta;
    const dy = dirY * this.speed * delta;
    const distance = Math.hypot(dx, dy);
    const origin = this.actor.transform.getPosition();
    const maxStep = this.terrain.tile * PILOT.stepTiles;
    const steps = Math.max(1, Math.ceil(distance / maxStep));

    let prevX = origin.x;
    let prevY = origin.y;
    for (let step = 1; step <= steps; step++) {
      const fraction = step / steps;
      const sampleX = origin.x + dx * fraction;
      const sampleY = origin.y + dy * fraction;
      if (this.hitsSolid(sampleX, sampleY)) {
        this.actor.transform.translate(prevX - origin.x, prevY - origin.y);
        this.end("impact");
        return;
      }
      prevX = sampleX;
      prevY = sampleY;
    }

    this.actor.transform.translate(dx, dy);
    this.actor.transform.setRotation(this.angle);
    this.revealHere();
    this.emitTrail(delta, dirX, dirY);
  }

  render(): void {
    if (!this.alive) return;
    const pos = this.actor.transform.getRenderPosition();
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const warning = this.remaining < this.warningSeconds && Math.sin(this.blinkPhase) > 0;
    const bodyColor = warning ? PILOT.body.warningColor : PILOT.body.color;

    const wingX = pos.x + cos * PILOT.wing.offset;
    const wingY = pos.y + sin * PILOT.wing.offset;
    Draw.rect({
      position: { x: wingX - PILOT.wing.length / 2, y: wingY - PILOT.wing.width / 2, z: SORT_ORDER.dwarfs },
      size: { width: PILOT.wing.length, height: PILOT.wing.width },
      rotation: this.angle,
      color: PILOT.wing.color,
      outline: { width: PILOT.wing.outlineWidth, color: PILOT.wing.outline },
    });

    Draw.rect({
      position: { x: pos.x - PILOT.body.length / 2, y: pos.y - PILOT.body.width / 2, z: SORT_ORDER.dwarfs },
      size: { width: PILOT.body.length, height: PILOT.body.width },
      rotation: this.angle,
      color: bodyColor,
      outline: { width: PILOT.body.outlineWidth, color: PILOT.body.outline },
    });

    const noseColor = warning ? PILOT.body.warningColor : PILOT.nose.color;
    Draw.circle({
      position: {
        x: pos.x + cos * PILOT.nose.offset,
        y: pos.y + sin * PILOT.nose.offset,
        z: SORT_ORDER.effects,
      },
      radius: PILOT.nose.radius,
      color: AxiomColor.withAlpha(noseColor, 255),
      material: Glow.material,
      params: this.noseGlow,
    });
  }

  private hitsSolid(x: number, y: number) {
    const tile = this.terrain.tile;
    const radius = this.hitRadius * tile;
    const fromX = Math.floor((x - radius) / tile);
    const toX = Math.floor((x + radius) / tile);
    const fromY = Math.floor((y - radius) / tile);
    const toY = Math.floor((y + radius) / tile);

    for (let gy = fromY; gy <= toY; gy++) {
      for (let gx = fromX; gx <= toX; gx++) {
        if (this.passThrough && Grid.isTileInBox(this.passThrough, { x: gx, y: gy })) continue;
        const nearX = AxiomMath.clamp(x, gx * tile, (gx + 1) * tile);
        const nearY = AxiomMath.clamp(y, gy * tile, (gy + 1) * tile);
        if (Math.hypot(nearX - x, nearY - y) > radius) continue;
        if (this.terrain.world.getType(gx, gy) === BlocksID.structure) continue;
        if (this.terrain.isSolid(gx, gy)) return true;
      }
    }
    return false;
  }

  private revealHere() {
    const pos = this.actor.transform.getPosition();
    const tile = this.terrain.worldToTile(pos);
    const index = this.terrain.world.tileIndex(tile.x, tile.y);
    if (index === this.lastTile) return;
    this.lastTile = index;
    this.discovery.revealAround(pos, this.revealRadius);
  }

  private emitTrail(delta: number, dirX: number, dirY: number) {
    this.trailTimer += delta;
    if (this.trailTimer < PILOT.trail.interval) return;
    this.trailTimer -= PILOT.trail.interval;
    const pos = this.actor.transform.getPosition();
    this.vfx.ember({
      x: pos.x + dirX * PILOT.trail.offset,
      y: pos.y + dirY * PILOT.trail.offset,
      life: PILOT.trail.life,
      minRadius: PILOT.trail.radius.min,
      maxRadius: PILOT.trail.radius.max,
      maxAlpha: PILOT.trail.maxAlpha,
      style: "pilot",
    });
  }

  private end(reason: PilotEndReason) {
    if (!this.alive) return;
    this.alive = false;
    const pos = this.actor.transform.getPosition();
    this.onEnd?.({ x: pos.x, y: pos.y }, reason);
    this.actor.selfDestroy();
  }
}
