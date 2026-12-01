import PragmaComponent from "@pragma/component";
import { Draw } from "@aurora/urp/draw/draw";
import type { MaterialParams } from "@aurora/urp/draw/drawTypes";
import AxiomColor from "@axiom/color";
import AxiomMath from "@axiom/math";
import Noise from "@axiom/noise";
import Time from "@engine/time";
import { SORT_ORDER } from "../../content/render";
import Glow from "../../gpu/glow";
import { WORLD } from "../../sceneData";
import Discovery from "../../systems/world/discovery";
import Vfx from "../../systems/world/vfx";
import type World from "../../world/world";
import Lamp from "../common/lamp";
import Ballistic from "./ballistic";

const SIZZLE = {
  core: {
    radius: { min: 4, max: 9 },
    jitter: 3,
    pulseSpeed: 38,
    intensity: 10,
    color: [255, 225, 215, 255] as RGBA,
  },
  halo: {
    radius: { min: 14, max: 24 },
    alpha: 95,
    intensity: 3.5,
    color: [255, 40, 35, 255] as RGBA,
  },
  trail: {
    interval: 0.02,
    life: 0.4,
    radius: { min: 3, max: 11 },
    maxAlpha: 200,
  },
  sparks: {
    interval: 0.016,
    burst: [1, 3],
    speed: [180, 520],
    life: [0.14, 0.34],
  },
};

const noise = new Noise(19);

interface FlareEffectProps {
  revealRadius: number;
  fadeDuration: number;
  stickDuration: number;
}

export default class FlareEffect extends PragmaComponent {
  private readonly revealRadius: number;
  private readonly fadeDuration: number;
  private readonly stickDuration: number;
  private readonly phase = AxiomMath.randomFloat(0, 1000);
  private trailTimer = 0;
  private sparkTimer = 0;
  private strength = 1;
  private lastTile = -1;
  declare private world: World;
  declare private discovery: Discovery;
  declare private vfx: Vfx;
  declare private glowParams: {
    core: MaterialParams;
    halo: MaterialParams;
  };

  constructor(internal: InternalPCProps, props: FlareEffectProps) {
    super(internal);
    this.revealRadius = props.revealRadius;
    this.fadeDuration = props.fadeDuration;
    this.stickDuration = props.stickDuration;
  }

  awake(): void {
    this.world = this.scene.sharedData.require(WORLD);
    this.discovery = this.scene.getSystem(Discovery);
    this.vfx = this.scene.getSystem(Vfx);
    this.glowParams = {
      core: Glow.material.pack({ intensity: SIZZLE.core.intensity }),
      halo: Glow.material.pack({ intensity: SIZZLE.halo.intensity }),
    };
  }

  start(): void {
    this.revealHere();
  }

  fixedUpdate(): void {
    const delta = Time.getFixedDeltaTime();
    if (delta === 0) return;

    this.revealHere();
    this.updateFade();
    this.emitTrail(delta);
    this.emitSparks(delta);
  }

  render(): void {
    if (this.strength <= 0) return;
    const position = this.actor.transform.getRenderPosition();
    const now = Time.getTimeInSeconds() * SIZZLE.core.pulseSpeed + this.phase;
    const pulse = AxiomMath.clamp(noise.fractal1D(now) * 2 + 0.5, 0, 1);
    const jitterX = noise.fractal1D(now * 1.3 + 41) * 2 * SIZZLE.core.jitter * this.strength;
    const jitterY = noise.fractal1D(now * 1.3 + 97) * 2 * SIZZLE.core.jitter * this.strength;
    const scale = AxiomMath.lerp(0.35, 1, this.strength);

    Draw.circle({
      position: { x: position.x, y: position.y, z: SORT_ORDER.sparks },
      radius: AxiomMath.lerp(SIZZLE.halo.radius.min, SIZZLE.halo.radius.max, pulse) * scale,
      color: AxiomColor.withAlpha(SIZZLE.halo.color, Math.round(SIZZLE.halo.alpha * this.strength)),
      material: Glow.material,
      params: this.glowParams.halo,
    });
    Draw.circle({
      position: { x: position.x + jitterX, y: position.y + jitterY, z: SORT_ORDER.effects },
      radius: AxiomMath.lerp(SIZZLE.core.radius.min, SIZZLE.core.radius.max, pulse) * scale,
      color: AxiomColor.withAlpha(SIZZLE.core.color, Math.round(255 * this.strength)),
      material: Glow.material,
      params: this.glowParams.core,
    });
  }

  private updateFade() {
    const ballistic = this.getSibling(Ballistic);
    const lamp = this.getSibling(Lamp);
    if (!ballistic) return;
    const window = ballistic.isStopped ? this.stickDuration : this.fadeDuration;
    this.strength = window > 0 ? AxiomMath.clamp(ballistic.timeLeft / window, 0, 1) : 1;
    if (lamp) lamp.strength = this.strength;
  }

  private revealHere() {
    const position = this.actor.transform.getPosition();
    const tile = this.world.worldToTile(position);
    const index = this.world.tileIndex(tile.x, tile.y);
    if (index === this.lastTile) return;
    this.lastTile = index;
    this.discovery.reveal(position, this.revealRadius * this.world.meta.tileInPixels, true);
  }

  private emitTrail(delta: number) {
    const ballistic = this.getSibling(Ballistic);
    if (ballistic?.isStopped || this.strength <= 0.05) return;

    this.trailTimer += delta;
    if (this.trailTimer < SIZZLE.trail.interval) return;
    this.trailTimer -= SIZZLE.trail.interval;
    const position = this.actor.transform.getPosition();
    this.vfx.ember({
      x: position.x,
      y: position.y,
      life: SIZZLE.trail.life,
      minRadius: SIZZLE.trail.radius.min,
      maxRadius: SIZZLE.trail.radius.max * AxiomMath.lerp(0.4, 1, this.strength),
      maxAlpha: SIZZLE.trail.maxAlpha * this.strength,
      style: "flare",
    });
  }

  private emitSparks(delta: number) {
    if (this.strength <= 0.05) return;
    this.sparkTimer += delta;
    while (this.sparkTimer >= SIZZLE.sparks.interval) {
      this.sparkTimer -= SIZZLE.sparks.interval;
      const position = this.actor.transform.getPosition();
      const count = AxiomMath.randomInt(SIZZLE.sparks.burst[0], SIZZLE.sparks.burst[1]);
      for (let spawned = 0; spawned < count; spawned++) {
        if (Math.random() > this.strength) continue;
        const angle = AxiomMath.randomFloat(0, Math.PI * 2);
        const speed =
          AxiomMath.randomFloat(SIZZLE.sparks.speed[0], SIZZLE.sparks.speed[1]) *
          AxiomMath.lerp(0.5, 1, this.strength);
        this.vfx.spark({
          x: position.x,
          y: position.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: AxiomMath.randomFloat(SIZZLE.sparks.life[0], SIZZLE.sparks.life[1]),
          strength: this.strength,
          style: "flare",
        });
      }
    }
  }
}
