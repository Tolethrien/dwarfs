import type { RecordAmounts } from "@/core/debugger/modules/record/report";
import { BLOCKS, BlocksID, isNatural } from "../game/content/blocks";
import { PhaseID } from "../game/content/phases";
import { generateMap, MAP_GEN } from "../game/mapGen/mapGen";
import World from "../game/world/world";
import { isInCampMine } from "../game/world/campZone";

// only the world and the generator here: the phase balance runs this on a worker thread

export interface ZonesInput {
  seeds: number[];
  phase: PhaseID;
}

// the blocks a ball can break in the phase's zone: Phase 1 the camp grotto above the Great Wall,
// Phase 2 everything else
export function zoneBlocks(world: World, phase: PhaseID): RecordAmounts {
  const counts: RecordAmounts = {};
  const size = world.mapInTiles;
  for (let gy = 0; gy < size.height; gy++)
    for (let gx = 0; gx < size.width; gx++) {
      if (isInCampMine(world, gx, gy) !== (phase === PhaseID.phase1)) continue;
      const type = world.getType(gx, gy);
      if (!isBreakable(type) || world.isLocked(gx, gy)) continue;
      const name = BlocksID[type];
      counts[name] = (counts[name] ?? 0) + 1;
    }
  return counts;
}

export function isBreakable(type: BlocksID) {
  return isNatural(type) && BLOCKS[type].str !== Infinity;
}

export function generateZones(input: ZonesInput, report?: (done: number) => void): RecordAmounts[] {
  return input.seeds.map((seed, index) => {
    const world = new World(MAP_GEN.world);
    generateMap(world, seed);
    report?.(index + 1);
    return zoneBlocks(world, input.phase);
  });
}
