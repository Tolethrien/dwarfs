import AxiomMath from "@axiom/math";
import { Draw } from "@aurora/urp/draw/draw";
import type { MaterialParams } from "@aurora/urp/draw/drawTypes";
import { isNatural } from "../content/blocks";
import { SORT_ORDER } from "../content/render";
import Glow from "../gpu/glow";
import type { Hit } from "../systems/world/terrain";
import ParticlePool from "./pool";
import { solidAt, type VfxConnect, type VfxContext, type VfxLayer } from "./vfx";

// strength: 0-1 of a hit that didn't break its block; a deflected one is weak, a wound grows with
// the share of the strength it took. Sparks fly out of the face along its normal, streak behind by
// streak seconds of their flight, cool from hot to cool and go out; one that reaches rock goes out at once
export const SPARKS = {
  capacity: 1500,
  viewMargin: 200,
  deflected: 0.15,
  wound: { weak: 0.35, strong: 1 },
  mined: 1,
  count: [2, 15],
  speed: [400, 900],
  spread: 0.6,
  gravity: 900,
  life: [0.2, 0.4],
  streak: 0.025,
  width: [3, 1],
  hot: [255, 240, 190] as RGB,
  cool: [255, 110, 30] as RGB,
  intensity: 6,
  flash: { seconds: 0.1, radius: [80, 200], intensity: 2, color: [255, 200, 140, 255] as RGBA },
};

export type SparkStyle = "pick" | "flare" | "pilot";

export interface SparkEmitProps {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly life: number;
  readonly strength?: number;
  readonly style?: SparkStyle;
}

const FLARE_SPARKS = {
  gravity: 650,
  streak: 0.026,
  width: [3.2, 1] as const,
  hot: [255, 230, 210] as RGB,
  cool: [255, 40, 30] as RGB,
  intensity: 7,
};

const PILOT_SPARKS = {
  gravity: 350,
  streak: 0.028,
  width: [3.2, 1] as const,
  hot: [215, 248, 255] as RGB,
  cool: [55, 155, 255] as RGB,
  intensity: 7,
};

const STYLE_INDEX: Record<SparkStyle, number> = {
  pick: 0,
  flare: 1,
  pilot: 2,
};

const FIELDS = ["x", "y", "vx", "vy", "age", "life", "strength", "style"] as const;

export default class SparksLayer implements VfxLayer {
  private readonly pool = new ParticlePool(SPARKS.capacity, FIELDS);
  private readonly params: MaterialParams[] = [];
  // one props object for every spark: render is a hot path, Draw copies what it needs
  private readonly line = {
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    z: SORT_ORDER.sparks,
    width: 0,
    cap: "round" as const,
    color: [255, 255, 255, 255] as RGBA,
    material: Glow.material,
    params: undefined as MaterialParams | undefined,
  };

  public attach(ctx: VfxContext, connect: VfxConnect) {
    this.params.length = 0;
    this.params.push(
      Glow.material.pack({ intensity: SPARKS.intensity }),
      Glow.material.pack({ intensity: FLARE_SPARKS.intensity }),
      Glow.material.pack({ intensity: PILOT_SPARKS.intensity }),
    );
    this.line.material = Glow.material;
    connect(ctx.events.terrain.deflected, (tile) => {
      if (!isNatural(tile.type)) return;
      this.burst(tile.hit, SPARKS.deflected, ctx);
    });
    connect(ctx.events.terrain.damaged, (tile) => {
      if (!tile.hit || !isNatural(tile.type)) return;
      const dealt = AxiomMath.clamp(tile.dealt, 0, 1);
      this.burst(tile.hit, AxiomMath.lerp(SPARKS.wound.weak, SPARKS.wound.strong, dealt), ctx);
    });
    connect(ctx.events.terrain.mined, (tile) => {
      if (!isNatural(tile.type)) return;
      this.burst(tile.hit, SPARKS.mined, ctx);
    });
  }

  public emit(props: SparkEmitProps) {
    const sparks = this.pool.data;
    const index = this.pool.alloc();
    sparks.x[index] = props.x;
    sparks.y[index] = props.y;
    sparks.vx[index] = props.vx;
    sparks.vy[index] = props.vy;
    sparks.age[index] = 0;
    sparks.life[index] = props.life;
    sparks.strength[index] = props.strength ?? 1;
    sparks.style[index] = STYLE_INDEX[props.style ?? "pick"];
  }

  // the saltpetre of a pyro and blasts get their own look, the sparks are a pick's
  public burst(hit: Hit, strength: number, ctx: VfxContext) {
    if (hit.cause !== "strike") return;
    if (!ctx.inView(hit.point.x, hit.point.y, 0, 0, SPARKS.viewMargin)) return;

    const flash = SPARKS.flash;
    ctx.flash({
      x: hit.point.x,
      y: hit.point.y,
      seconds: flash.seconds,
      radius: AxiomMath.lerp(flash.radius[0], flash.radius[1], strength),
      intensity: flash.intensity * strength,
      color: flash.color,
      occluded: true,
    });

    const count = Math.round(AxiomMath.lerp(SPARKS.count[0], SPARKS.count[1], strength));
    const normal = Math.atan2(hit.normal.y, hit.normal.x);
    for (let spark = 0; spark < count; spark++) {
      const angle = normal + AxiomMath.randomFloat(-SPARKS.spread, SPARKS.spread);
      const speed = AxiomMath.randomFloat(SPARKS.speed[0], SPARKS.speed[1]) * AxiomMath.lerp(0.6, 1, strength);
      this.emit({
        // off the face a little: the contact lies on the block's edge
        x: hit.point.x + hit.normal.x * 2,
        y: hit.point.y + hit.normal.y * 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: AxiomMath.randomFloat(SPARKS.life[0], SPARKS.life[1]),
        strength: strength,
        style: "pick",
      });
    }
  }

  public update(delta: number, _rawDelta: number, ctx: VfxContext) {
    if (delta === 0 || this.pool.count === 0) return;
    const sparks = this.pool.data;
    const world = ctx.world;
    const tile = ctx.tile;
    let index = 0;
    while (index < this.pool.count) {
      const styleId = sparks.style[index];
      const style = sparkConfig(styleId);
      sparks.age[index] += delta;
      sparks.vy[index] += style.gravity * delta;
      sparks.x[index] += sparks.vx[index] * delta;
      sparks.y[index] += sparks.vy[index] * delta;
      const blocked = styleId === STYLE_INDEX.pick && solidAt(world, tile, sparks.x[index], sparks.y[index]);
      if (sparks.age[index] >= sparks.life[index] || blocked) {
        this.pool.remove(index);
        continue;
      }
      index++;
    }
  }

  public render() {
    if (this.pool.count === 0) return;
    const sparks = this.pool.data;
    const line = this.line;
    for (let index = 0; index < this.pool.count; index++) {
      const styleId = sparks.style[index];
      const style = sparkConfig(styleId);
      const cooled = sparks.age[index] / sparks.life[index];
      const left = (1 - cooled) * AxiomMath.lerp(0.5, 1, sparks.strength[index]);
      line.from.x = sparks.x[index];
      line.from.y = sparks.y[index];
      line.to.x = sparks.x[index] - sparks.vx[index] * style.streak;
      line.to.y = sparks.y[index] - sparks.vy[index] * style.streak;
      line.width = AxiomMath.lerp(style.width[0], style.width[1], cooled);
      line.params = this.params[styleId];
      for (let channel = 0; channel < 3; channel++)
        line.color[channel] = Math.round(AxiomMath.lerp(style.hot[channel], style.cool[channel], cooled) * left);
      Draw.line(line);
    }
  }

  public clear() {
    this.pool.clear();
  }
}

function sparkConfig(styleId: number) {
  if (styleId === STYLE_INDEX.flare) return FLARE_SPARKS;
  if (styleId === STYLE_INDEX.pilot) return PILOT_SPARKS;
  return SPARKS;
}
