import PragmaComponent from "@pragma/component";
import AABB, { type Bounds } from "@axiom/AABB";
import AxiomMath from "@axiom/math";
import { Draw } from "@aurora/urp/draw/draw";
import { Camera } from "@engine/camera/camera";
import { SORT_ORDER } from "../../content/render";
import Terrain from "../../systems/world/terrain";
import Durability from "./durability";

export interface RectLookStyle {
  readonly fill: RGBA;
  readonly border: RGBA;
  readonly borderWidth: number;
  readonly damagedShade: number;
}

export interface RectLookProps {
  rect: Rect;
  look: RectLookStyle;
  oneWay?: boolean;
  zIndex?: number;
}

const ONE_WAY_ARROW = {
  offsets: [-0.28, 0, 0.28],
  tip: 0.34,
  tail: -0.22,
  wing: 0.55,
  maxWingRatio: 0.1,
  color: [245, 232, 195, 230] as RGBA,
};

export function drawOneWayArrows(rect: Rect, color: RGBA, z: number, width: number) {
  const cos = Math.cos(rect.rotation);
  const sin = Math.sin(rect.rotation);
  const normalX = -sin;
  const normalY = cos;
  const wing = Math.min(rect.h * ONE_WAY_ARROW.wing, rect.w * ONE_WAY_ARROW.maxWingRatio);
  const tipOffset = rect.h * ONE_WAY_ARROW.tip;
  const tailOffset = rect.h * ONE_WAY_ARROW.tail;
  for (const factor of ONE_WAY_ARROW.offsets) {
    const along = rect.w * factor;
    const baseX = rect.x + cos * along;
    const baseY = rect.y + sin * along;
    const tip = { x: baseX + normalX * tipOffset, y: baseY + normalY * tipOffset };
    const left = { x: baseX - cos * wing + normalX * tailOffset, y: baseY - sin * wing + normalY * tailOffset };
    const right = { x: baseX + cos * wing + normalX * tailOffset, y: baseY + sin * wing + normalY * tailOffset };
    Draw.line({ from: left, to: tip, width: width, color: color, z: z });
    Draw.line({ from: right, to: tip, width: width, color: color, z: z });
  }
}

export default class RectLook extends PragmaComponent {
  private readonly rect: Rect;
  private readonly look: RectLookStyle;
  private readonly oneWay: boolean;
  private readonly zIndex: number;
  private readonly bounds: Bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  declare private terrain: Terrain;

  constructor(internal: InternalPCProps, props: RectLookProps) {
    super(internal);
    this.rect = { ...props.rect };
    this.look = props.look;
    this.oneWay = props.oneWay ?? false;
    this.zIndex = props.zIndex ?? SORT_ORDER.buildings;
    AABB.rotatedBounds(this.bounds, this.rect.x, this.rect.y, this.rect.w, this.rect.h, this.rect.rotation);
  }

  awake(): void {
    this.terrain = this.scene.getSystem(Terrain);
  }

  render(): void {
    const view = Camera.getViewBounds;
    if (
      this.bounds.maxX < view.min.x ||
      this.bounds.minX > view.max.x ||
      this.bounds.maxY < view.min.y ||
      this.bounds.minY > view.max.y
    )
      return;
    const durability = this.getSibling(Durability);
    const hurt = durability ? durability.hurt : 0;
    const look = this.look;
    const shade = AxiomMath.lerp(1, look.damagedShade, hurt);
    const fill: RGBA = [look.fill[0] * shade, look.fill[1] * shade, look.fill[2] * shade, look.fill[3]];
    const border: RGBA = [look.border[0] * shade, look.border[1] * shade, look.border[2] * shade, look.border[3]];
    const rect = this.rect;
    Draw.rect({
      position: { x: rect.x - rect.w / 2, y: rect.y - rect.h / 2, z: this.zIndex },
      size: { width: rect.w, height: rect.h },
      rotation: rect.rotation,
      color: fill,
      outline: { width: look.borderWidth * this.terrain.tile, color: border },
    });
    if (this.oneWay) {
      const arrowColor: RGBA = [
        ONE_WAY_ARROW.color[0] * shade,
        ONE_WAY_ARROW.color[1] * shade,
        ONE_WAY_ARROW.color[2] * shade,
        ONE_WAY_ARROW.color[3],
      ];
      drawOneWayArrows(rect, arrowColor, this.zIndex + 0.01, look.borderWidth * this.terrain.tile);
    }
  }
}
