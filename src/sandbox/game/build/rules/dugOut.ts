import { BlocksID } from "../../content/blocks";
import type { BuildRule } from "../build";

export function dugOut(reason = "Dig its room out first", allowRails = false): BuildRule {
  return {
    check(placement, ctx) {
      const rock = placement.tiles.filter((tile) => {
        const type = ctx.world.getType(tile.x, tile.y);
        return type !== BlocksID.air && !(allowRails && type === BlocksID.rail);
      });
      if (rock.length > 0) return { reason: reason, tiles: rock };
      return undefined;
    },
  };
}
