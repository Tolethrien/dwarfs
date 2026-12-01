import InputManager from "@engine/inputManager";
import type { BuildContext, BuildTool } from "../build";
import { BUILD_LOOK } from "../look";

export function lockRockTool(): BuildTool {
  let painted: Position2D[] | undefined;
  let locking = true;

  function eligible(tile: Position2D, mode: boolean, ctx: BuildContext) {
    if (!ctx.world.isTileDiscovered(tile.x, tile.y)) return false;
    if (mode) return ctx.terrain.canLock(tile.x, tile.y) && !ctx.terrain.isLocked(tile.x, tile.y);
    return ctx.terrain.isLocked(tile.x, tile.y);
  }

  return {
    hint: "Drag over rock to lock or unlock it",

    update(ctx) {
      if (!ctx.asking && !ctx.hoveredUi && InputManager.onActionPressed("place")) {
        const start = ctx.mouseTile();
        locking = !ctx.terrain.isLocked(start.x, start.y);
        painted = [];
      }
      if (!painted) return;
      if (InputManager.onActionReleased("place")) {
        const tiles = painted;
        painted = undefined;
        for (const tile of tiles) ctx.terrain.setLocked(tile.x, tile.y, locking);
        return;
      }
      const tile = ctx.mouseTile();
      if (!eligible(tile, locking, ctx)) return;
      if (!painted.some((other) => other.x === tile.x && other.y === tile.y)) painted.push(tile);
    },

    render(ctx) {
      if (painted !== undefined) {
        const color = locking ? BUILD_LOOK.locked.paint.lock : BUILD_LOOK.locked.paint.unlock;
        ctx.drawTiles(painted, color);
        return;
      }
      if (ctx.hoveredUi) return;
      const tile = ctx.mouseTile();
      if (!ctx.world.isTileDiscovered(tile.x, tile.y)) return;
      const locked = ctx.terrain.isLocked(tile.x, tile.y);
      if (!locked && !ctx.terrain.canLock(tile.x, tile.y)) return;
      const look = locked ? BUILD_LOOK.outline.refused : BUILD_LOOK.locked.build;
      ctx.drawBox({ x: tile.x, y: tile.y, w: 1, h: 1 }, look, BUILD_LOOK.locked.width);
    },

    cancel() {
      painted = undefined;
    },
  };
}
