import type { ShaftJoint } from "../../world/railShape";
import type { BuildRule, Placement } from "../build";

export interface JointPlacement extends Placement {
  readonly joint: ShaftJoint;
}

export function jointSpacing(spacing: number): BuildRule<JointPlacement> {
  return {
    check(placement, ctx) {
      const tile = placement.joint.tile;
      if (ctx.rails.joints.some((other) => other.tile.x === tile.x && Math.abs(other.tile.y - tile.y) < spacing))
        return { reason: `Joints on the same wall are at least ${spacing} rows apart`, tiles: [] };
      return undefined;
    },
  };
}
