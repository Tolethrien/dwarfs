import PragmaActor from "@pragma/actor";
import PragmaComponent from "@pragma/component";
import { Draw, Light } from "@aurora/urp/draw/draw";
import Time from "@engine/time";
import { SORT_ORDER } from "../content/render";
import Glow from "../gpu/glow";

export type IntroPropKind = "bomb" | "drill";

const PROP = {
  bomb: {
    radius: 26,
    body: [42, 40, 48, 255] as RGBA,
    outline: [18, 16, 22, 255] as RGBA,
    fuse: [180, 145, 95, 255] as RGBA,
    spark: [255, 195, 70, 255] as RGBA,
    light: { color: [255, 170, 70, 255] as RGBA, radius: 180, intensity: 0.9 },
  },
  drill: {
    width: 58,
    height: 76,
    body: [120, 130, 145, 255] as RGBA,
    outline: [32, 36, 44, 255] as RGBA,
    tip: [235, 175, 55, 255] as RGBA,
    spark: [255, 220, 120, 255] as RGBA,
    light: { color: [255, 200, 110, 255] as RGBA, radius: 240, intensity: 0.7 },
  },
};

class IntroPropLook extends PragmaComponent {
  private elapsed = 0;

  constructor(
    internal: InternalPCProps,
    private readonly kind: IntroPropKind,
    private readonly scale = 1,
  ) {
    super(internal);
  }

  update(): void {
    this.elapsed += Time.getRawDeltaTime();
  }

  render(): void {
    const pos = this.actor.transform.getPosition();
    if (this.kind === "bomb") {
      const look = PROP.bomb;
      const scale = this.scale;
      const radius = look.radius * scale;
      Draw.circle({
        position: { x: pos.x, y: pos.y, z: SORT_ORDER.dwarfs },
        radius: radius,
        color: look.body,
        outline: { width: Math.max(2, 4 * scale), color: look.outline },
      });
      Draw.rect({
        position: { x: pos.x - 3 * scale, y: pos.y - radius - 14 * scale, z: SORT_ORDER.dwarfs },
        size: { width: 6 * scale, height: 14 * scale },
        color: look.fuse,
      });
      const pulse = (7 + Math.sin(this.elapsed * 32) * 3) * scale;
      Draw.circle({
        position: { x: pos.x, y: pos.y - radius - 16 * scale, z: SORT_ORDER.effects },
        radius: pulse,
        color: look.spark,
        material: Glow.material,
        params: Glow.material.pack({ intensity: 3 }),
      });
      Light.point({
        position: { x: pos.x, y: pos.y - radius - 16 * scale },
        radius: look.light.radius * scale,
        color: look.light.color,
        intensity: look.light.intensity,
      });
      return;
    }
    const look = PROP.drill;
    const jitter = Math.sin(this.elapsed * 45) * 3;
    Draw.rect({
      position: { x: pos.x - look.width / 2 + jitter, y: pos.y - look.height / 2, z: SORT_ORDER.dwarfs },
      size: { width: look.width, height: look.height * 0.65 },
      color: look.body,
      outline: { width: 4, color: look.outline },
    });
    Draw.rect({
      position: { x: pos.x - look.width * 0.28 + jitter, y: pos.y + look.height * 0.15, z: SORT_ORDER.dwarfs },
      size: { width: look.width * 0.56, height: look.height * 0.35 },
      color: look.tip,
      outline: { width: 3, color: look.outline },
    });
    for (let index = 0; index < 4; index++) {
      const angle = this.elapsed * 18 + index * 1.6;
      const dx = Math.cos(angle) * 28;
      const dy = look.height * 0.45 - Math.abs(Math.sin(angle * 1.3)) * 22;
      Draw.circle({
        position: { x: pos.x + dx, y: pos.y + dy, z: SORT_ORDER.sparks },
        radius: 5,
        color: look.spark,
        material: Glow.material,
        params: Glow.material.pack({ intensity: 4 }),
      });
    }
    Light.point({
      position: pos,
      radius: look.light.radius,
      color: look.light.color,
      intensity: look.light.intensity,
    });
  }
}

export default class IntroProp extends PragmaActor {
  constructor(kind: IntroPropKind, position: Position2D, scale = 1) {
    super();
    this.transform.teleport(position.x, position.y);
    this.addComponent(IntroPropLook, kind, scale);
  }
}
