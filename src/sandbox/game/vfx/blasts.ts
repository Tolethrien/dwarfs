import { Draw } from "@aurora/urp/draw/draw";
import AxiomMath from "@axiom/math";
import Easing from "@axiom/easing";
import { SORT_ORDER } from "../content/render";
import Glow from "../gpu/glow";
import ParticlePool from "./pool";
import type { VfxLayer } from "./vfx";

export const BLASTS = {
  capacity: 512,
  duration: 0.9,
  chunks: 28,
  sparks: 36,
  gravity: 1100,
  glowIntensity: 3.5,
  coreColor: [255, 240, 185, 255] as RGBA,
  fireColor: [255, 130, 40, 255] as RGBA,
  ringColor: [255, 210, 130, 220] as RGBA,
  chunkColor: [90, 82, 74, 255] as RGBA,
  sparkColor: [255, 220, 120, 255] as RGBA,
  flashColor: [255, 200, 120, 255] as RGBA,
};

interface ActiveBlast {
  x: number;
  y: number;
  radius: number;
  age: number;
  duration: number;
}

const FIELDS = ["x", "y", "vx", "vy", "size", "age", "life", "spark"] as const;

export default class BlastsLayer implements VfxLayer {
  private readonly blasts: ActiveBlast[] = [];
  private readonly pool = new ParticlePool(BLASTS.capacity, FIELDS);
  private readonly glowParams = Glow.material.pack({ intensity: BLASTS.glowIntensity });

  public add(position: Position2D, radius: number, duration = BLASTS.duration) {
    this.blasts.push({ x: position.x, y: position.y, radius: radius, age: 0, duration: duration });
    const speedScale = radius / 260;
    const data = this.pool.data;
    for (let index = 0; index < BLASTS.chunks; index++) {
      const angle = AxiomMath.randomFloat(0, Math.PI * 2);
      const speed = AxiomMath.randomFloat(220, 780) * speedScale;
      const slot = this.pool.alloc();
      data.x[slot] = position.x;
      data.y[slot] = position.y;
      data.vx[slot] = Math.cos(angle) * speed;
      data.vy[slot] = Math.sin(angle) * speed - 220 * speedScale;
      data.size[slot] = AxiomMath.randomFloat(10, 26);
      data.age[slot] = 0;
      data.life[slot] = AxiomMath.randomFloat(0.45, duration);
      data.spark[slot] = 0;
    }
    for (let index = 0; index < BLASTS.sparks; index++) {
      const angle = AxiomMath.randomFloat(0, Math.PI * 2);
      const speed = AxiomMath.randomFloat(420, 1250) * speedScale;
      const slot = this.pool.alloc();
      data.x[slot] = position.x;
      data.y[slot] = position.y;
      data.vx[slot] = Math.cos(angle) * speed;
      data.vy[slot] = Math.sin(angle) * speed;
      data.size[slot] = AxiomMath.randomFloat(5, 11);
      data.age[slot] = 0;
      data.life[slot] = AxiomMath.randomFloat(0.25, 0.55);
      data.spark[slot] = 1;
    }
  }

  public update(delta: number) {
    if (delta === 0) return;
    if (this.blasts.length > 0) {
      let kept = 0;
      for (const blast of this.blasts) {
        blast.age += delta;
        if (blast.age < blast.duration) this.blasts[kept++] = blast;
      }
      this.blasts.length = kept;
    }
    if (this.pool.count === 0) return;
    const data = this.pool.data;
    let index = 0;
    while (index < this.pool.count) {
      data.age[index] += delta;
      if (data.age[index] >= data.life[index]) {
        this.pool.remove(index);
        continue;
      }
      data.x[index] += data.vx[index] * delta;
      data.y[index] += data.vy[index] * delta;
      data.vy[index] += BLASTS.gravity * delta;
      index++;
    }
  }

  public render() {
    for (const blast of this.blasts) this.renderBlast(blast);
    if (this.pool.count === 0) return;
    const data = this.pool.data;
    for (let index = 0; index < this.pool.count; index++) {
      const fade = 1 - data.age[index] / data.life[index];
      const alpha = Math.round(fade * 255);
      if (data.spark[index] === 1) {
        Draw.circle({
          position: { x: data.x[index], y: data.y[index], z: SORT_ORDER.sparks },
          radius: data.size[index] * fade,
          color: [BLASTS.sparkColor[0], BLASTS.sparkColor[1], BLASTS.sparkColor[2], alpha],
          material: Glow.material,
          params: this.glowParams,
        });
      } else {
        const size = data.size[index] * (0.5 + fade * 0.5);
        Draw.rect({
          position: { x: data.x[index] - size / 2, y: data.y[index] - size / 2, z: SORT_ORDER.debris },
          size: { width: size, height: size },
          color: [BLASTS.chunkColor[0], BLASTS.chunkColor[1], BLASTS.chunkColor[2], alpha],
        });
      }
    }
  }

  public clear() {
    this.blasts.length = 0;
    this.pool.clear();
  }

  private renderBlast(blast: ActiveBlast) {
    const t = blast.age / blast.duration;
    if (t < 0.65) {
      const ringT = Easing.easeOutCubic(t / 0.65);
      const ringAlpha = Math.round((1 - t / 0.65) * 220);
      Draw.circle({
        position: { x: blast.x, y: blast.y, z: SORT_ORDER.effects },
        radius: blast.radius * (0.2 + ringT * 1.15),
        color: [0, 0, 0, 0],
        outline: {
          width: Math.max(4, (1 - ringT) * 28),
          color: [BLASTS.ringColor[0], BLASTS.ringColor[1], BLASTS.ringColor[2], ringAlpha],
        },
        material: Glow.material,
        params: this.glowParams,
      });
    }
    if (t < 0.45) {
      const fireT = t / 0.45;
      const fireAlpha = Math.round((1 - fireT) * 240);
      const ease = Easing.easeOutCubic(fireT);
      Draw.circle({
        position: { x: blast.x, y: blast.y, z: SORT_ORDER.effects },
        radius: blast.radius * (0.25 + ease * 0.65),
        color: [BLASTS.fireColor[0], BLASTS.fireColor[1], BLASTS.fireColor[2], fireAlpha],
        material: Glow.material,
        params: this.glowParams,
      });
      Draw.circle({
        position: { x: blast.x, y: blast.y, z: SORT_ORDER.effects },
        radius: blast.radius * (0.15 + ease * 0.35),
        color: [BLASTS.coreColor[0], BLASTS.coreColor[1], BLASTS.coreColor[2], fireAlpha],
        material: Glow.material,
        params: this.glowParams,
      });
    }
  }
}
