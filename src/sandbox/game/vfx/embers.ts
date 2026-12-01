import AxiomMath from "@axiom/math";
import { Draw } from "@aurora/urp/draw/draw";
import type { MaterialParams } from "@aurora/urp/draw/drawTypes";
import { SORT_ORDER } from "../content/render";
import Glow from "../gpu/glow";
import ParticlePool from "./pool";
import type { VfxContext, VfxLayer } from "./vfx";

export type EmberStyle = "flare" | "pilot";

export interface EmberEmitProps {
  readonly x: number;
  readonly y: number;
  readonly life: number;
  readonly minRadius: number;
  readonly maxRadius: number;
  readonly maxAlpha?: number;
  readonly style?: EmberStyle;
}

interface EmberStyleData {
  readonly head: RGB;
  readonly tail: RGB;
  readonly intensity: number;
}

const EMBERS = {
  capacity: 1200,
  viewMargin: 120,
  defaultAlpha: 200,
};

const STYLE_INDEX: Record<EmberStyle, number> = {
  flare: 0,
  pilot: 1,
};

const STYLES: readonly EmberStyleData[] = [
  { head: [255, 110, 95], tail: [180, 20, 20], intensity: 3 },
  { head: [170, 240, 255], tail: [40, 120, 220], intensity: 3.5 },
];

const FIELDS = ["x", "y", "age", "life", "minRadius", "maxRadius", "maxAlpha", "style"] as const;

export default class EmbersLayer implements VfxLayer {
  private readonly pool = new ParticlePool(EMBERS.capacity, FIELDS);
  private readonly params: MaterialParams[] = [];
  // one props object for every ember: render is a hot path, Draw copies what it needs
  private readonly circle = {
    position: { x: 0, y: 0, z: SORT_ORDER.sparks },
    radius: 0,
    color: [255, 255, 255, 255] as RGBA,
    material: Glow.material,
    params: undefined as MaterialParams | undefined,
  };

  public attach() {
    this.params.length = 0;
    for (const style of STYLES) this.params.push(Glow.material.pack({ intensity: style.intensity }));
    this.circle.material = Glow.material;
  }

  public emit(props: EmberEmitProps) {
    const embers = this.pool.data;
    const index = this.pool.alloc();
    embers.x[index] = props.x;
    embers.y[index] = props.y;
    embers.age[index] = 0;
    embers.life[index] = props.life;
    embers.minRadius[index] = props.minRadius;
    embers.maxRadius[index] = props.maxRadius;
    embers.maxAlpha[index] = props.maxAlpha ?? EMBERS.defaultAlpha;
    embers.style[index] = STYLE_INDEX[props.style ?? "flare"];
  }

  public update(delta: number) {
    if (delta === 0 || this.pool.count === 0) return;
    const embers = this.pool.data;
    let index = 0;
    while (index < this.pool.count) {
      embers.age[index] += delta;
      if (embers.age[index] >= embers.life[index]) {
        this.pool.remove(index);
        continue;
      }
      index++;
    }
  }

  public render(ctx: VfxContext) {
    if (this.pool.count === 0) return;
    const embers = this.pool.data;
    const circle = this.circle;
    for (let index = 0; index < this.pool.count; index++) {
      const x = embers.x[index];
      const y = embers.y[index];
      if (!ctx.inView(x, y, 0, 0, EMBERS.viewMargin)) continue;
      const ratio = 1 - AxiomMath.clamp(embers.age[index] / embers.life[index], 0, 1);
      const styleId = embers.style[index];
      const style = STYLES[styleId];
      circle.position.x = x;
      circle.position.y = y;
      circle.radius = AxiomMath.lerp(embers.minRadius[index], embers.maxRadius[index], ratio);
      for (let channel = 0; channel < 3; channel++) {
        circle.color[channel] = Math.round(AxiomMath.lerp(style.tail[channel], style.head[channel], ratio));
      }
      circle.color[3] = Math.round(embers.maxAlpha[index] * ratio);
      circle.params = this.params[styleId];
      Draw.circle(circle);
    }
  }

  public clear() {
    this.pool.clear();
  }
}
