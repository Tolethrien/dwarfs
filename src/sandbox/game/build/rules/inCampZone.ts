import { campSurfaceAreas, isInCampMine } from "../../world/campZone";
import type { BuildRule } from "../build";

export function inCampMine(reason = "Buildings go inside the camp grotto"): BuildRule {
  return {
    check(placement, ctx) {
      const outside = placement.tiles.filter((tile) => !isInCampMine(ctx.world, tile.x, tile.y));
      if (outside.length > 0) return { reason: reason, tiles: outside };
      return undefined;
    },
  };
}

export function inCampSurface(reason = "Stands on the surface by the shaft"): BuildRule {
  return {
    check(placement, ctx) {
      const box = placement.base;
      if (box === undefined) return undefined;
      const fits = campSurfaceAreas(ctx.world).some(
        (area) =>
          box.x >= area.x &&
          box.y >= area.y &&
          box.x + box.w <= area.x + area.w &&
          box.y + box.h <= area.y + area.h,
      );
      if (!fits) return { reason: reason, tiles: [] };
      return undefined;
    },
  };
}
