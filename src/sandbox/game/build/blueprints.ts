import Grid from "@axiom/grid";
import { assert } from "@axiom/utils";
import { STATION } from "../actors/station";
import Structure from "../actors/structure";
import type { RectLookStyle } from "../components/structures/rectLook";
import ShaftDigging from "../components/mine/shaftDigging";
import type { ResourceCost } from "../content/resources";
import { BUILDINGS, STRUCTURES, type BuildingsID } from "../content/structures";
import { MINE_SHAFT } from "../sceneData";
import { buildingConnectors, buildingPlaceAt, type BuildingPlace, type ShaftSide } from "../world/buildingShape";
import { RAILS, drawRail, jointAt, railEnd, railTiles, railToward } from "../world/railShape";
import {
  crackLauncherBodyAt,
  crackTilesUnder,
  shaftLauncherAt,
  stationBodyAt,
  stationFootprint,
} from "../world/stationShape";
import type { BuildRule, BuildTool, Placement } from "./build";
import { BUILD_LOOK } from "./look";
import { aboveShaftBottom } from "./rules/aboveShaftBottom";
import { clearSpace } from "./rules/clearSpace";
import { discovered } from "./rules/discovered";
import { dugOut } from "./rules/dugOut";
import { inCampMine, inCampSurface } from "./rules/inCampZone";
import { insideMap } from "./rules/insideMap";
import { jointSpacing, type JointPlacement } from "./rules/jointSpacing";
import { railAnchored, railBranching, railClearance, type RailPlacement } from "./rules/railRules";
import { shaftFitsMap, shaftLimit } from "./rules/shaftRules";
import { stationSpacing, type StationPlacement } from "./rules/stationSpacing";
import { uniqueBuilding } from "./rules/uniqueBuilding";
import { boxShape, rectShape, tilesOfShape, type BuildLayer } from "./space";
import type { BuildElementID } from "../content/build";
import { drag } from "./tools/drag";
import { fixed } from "./tools/fixed";
import { removeTool } from "./tools/remove";
import { stamp } from "./tools/stamp";

const BLUEPRINTS = {
  railReach: 1.5,
};

interface BuildingPlacement extends Placement {
  readonly place: BuildingPlace;
}

interface StructurePlacement extends Placement {
  readonly rect: Rect;
}

interface ShaftLauncherPlacement extends Placement {
  readonly body: Box;
  readonly side: ShaftSide;
}

export interface StructureBlueprintConfig {
  // what a save keeps of a structure, its look and numbers come back from here
  readonly element: BuildElementID;
  readonly name: string;
  readonly cost: ResourceCost;
  readonly size: Size2D;
  readonly layer?: BuildLayer;
  readonly rotatable?: boolean;
  readonly snap?: boolean;
  readonly solid?: boolean;
  readonly oneWay?: boolean;
  readonly allowRails?: boolean;
  readonly hp?: number;
  readonly returnCost?: ResourceCost;
  readonly look?: RectLookStyle;
  readonly rules?: readonly BuildRule<StructurePlacement>[];
}

export function shaftSegmentTool(segment: number, title: string, cost: ResourceCost): BuildTool {
  return fixed({
    title: title,
    cost: cost,
    locate(ctx) {
      const digging = ctx.scene.sharedData.require(MINE_SHAFT).getComponent(ShaftDigging);
      assert(digging !== undefined, "The shaft has no ShaftDigging");
      return { base: digging.outline(segment), tiles: [] };
    },
    pickRules: [shaftLimit(segment), shaftFitsMap(segment)],
    build(_placement, ctx) {
      const digging = ctx.scene.sharedData.require(MINE_SHAFT).getComponent(ShaftDigging);
      assert(digging !== undefined, "The shaft has no ShaftDigging");
      digging.deepen(segment);
    },
  });
}

export function buildingTool(id: BuildingsID, title: string, cost: ResourceCost): BuildTool {
  const onSurface = BUILDINGS[id].placement === "surface";
  return stamp<BuildingPlacement>({
    title: title,
    cost: cost,
    locate(anchor, _rotation, ctx) {
      const place = buildingPlaceAt(ctx.world, id, anchor);
      const tiles =
        place.mode === "free" ? [...Grid.tilesIn(place.base), ...buildingConnectors(place.base)] : Grid.tilesIn(place.base);
      return {
        place: place,
        base: place.base,
        reserve: place.mode === "surface" ? undefined : place.reserve,
        tiles: tiles,
        spaceShape: boxShape(place.reserve),
      };
    },
    rules: onSurface
      ? [uniqueBuilding(id), inCampSurface(), clearSpace({ reason: "Something else stands here", checkTerrain: false })]
      : [
          uniqueBuilding(id),
          insideMap(),
          inCampMine(),
          discovered(),
          clearSpace({ reason: "Something else keeps this room" }),
          dugOut(),
        ],
    build(placement, ctx) {
      ctx.buildings.build(id, placement.place);
    },
  });
}

export function shaftLauncherTool(title: string, cost: ResourceCost, returnCost?: ResourceCost): BuildTool {
  const spacing = STRUCTURES.shaftLauncher.spacing;
  return stamp<ShaftLauncherPlacement>({
    title: title,
    cost: cost,
    locate(anchor, _rotation, ctx) {
      const placed = shaftLauncherAt(ctx.world, anchor);
      return {
        body: placed.body,
        side: placed.side,
        base: placed.body,
        tiles: Grid.tilesIn(placed.body),
        spaceShape: boxShape(placed.body),
      };
    },
    rules: [
      insideMap(),
      aboveShaftBottom({ reason: "It goes only along the shaft, not under it" }),
      discovered(),
      {
        check(placement, ctx) {
          const stations = ctx.stations;
          const row = placement.body.y;
          const tooClose = stations.shaftLaunchers.some(
            (other) => other.shaftWall === placement.side && Math.abs(stations.launcherOf(other).tiles.y - row) < spacing,
          );
          if (tooClose) return { reason: `Launchers on the same wall are at least ${spacing} rows apart`, tiles: [] };
          return undefined;
        },
      },
      clearSpace({ reason: "Something else stands here" }),
    ],
    build(placement, ctx) {
      ctx.stations.buildShaftLauncher(placement.body, placement.side, returnCost);
    },
  });
}

export function crackLauncherTool(title: string, cost: ResourceCost, returnCost?: ResourceCost): BuildTool {
  return stamp<StationPlacement>({
    title: title,
    cost: cost,
    locate(anchor) {
      const body = crackLauncherBodyAt(anchor);
      const footprint = stationFootprint(body);
      return {
        body: body,
        base: footprint,
        tiles: Grid.tilesIn(footprint),
        spaceShape: boxShape(footprint),
      };
    },
    rules: [
      insideMap(),
      discovered(),
      {
        check(placement, ctx) {
          if (crackTilesUnder(ctx.world, placement.body).length === 0)
            return { reason: "Place directly above cracked obsidian", tiles: [] };
          return undefined;
        },
      },
      clearSpace({ reason: "Something else stands here" }),
      dugOut(),
    ],
    build(placement, ctx) {
      ctx.stations.buildCrackLauncher(placement.body, returnCost);
    },
  });
}

export function stationTool(title: string, cost: ResourceCost, returnCost?: ResourceCost): BuildTool {
  return stamp<StationPlacement>({
    title: title,
    cost: cost,
    locate(anchor) {
      const body = stationBodyAt(anchor);
      const footprint = stationFootprint(body);
      return {
        body: body,
        base: footprint,
        tiles: Grid.tilesIn(footprint),
        spaceShape: boxShape(footprint),
      };
    },
    rules: [
      insideMap(),
      stationSpacing(STATION.spacing),
      discovered(),
      clearSpace({ reason: "Something else keeps this room" }),
      dugOut(),
    ],
    build(placement, ctx) {
      ctx.stations.build(placement.body, returnCost);
    },
  });
}

export function jointTool(title: string, cost: ResourceCost): BuildTool {
  return stamp<JointPlacement>({
    title: title,
    cost: cost,
    locate(anchor, _rotation, ctx) {
      const joint = jointAt(ctx.world, anchor);
      const tile = joint.tile;
      const base = { x: tile.x, y: tile.y, w: 1, h: 1 };
      return {
        joint: joint,
        base: base,
        tiles: [tile, { x: tile.x, y: tile.y - 1 }, { x: tile.x, y: tile.y + 1 }],
        spaceShape: boxShape(base),
      };
    },
    rules: [
      aboveShaftBottom({ minRow: 0, reason: "It goes only on the shaft's walls" }),
      insideMap(),
      jointSpacing(RAILS.jointSpacing),
      discovered(),
      clearSpace(),
      dugOut(),
    ],
    build(placement, ctx) {
      ctx.rails.buildJoint(placement.joint);
    },
  });
}

export function railTool(cost: ResourceCost): BuildTool {
  return drag<RailPlacement>({
    cost: cost,
    hint: "Drag from a connector or rail",
    start(ctx) {
      const anchors = [...ctx.stations.railAnchors, ...ctx.buildings.railAnchors];
      const from = ctx.rails.nearestAnchor(ctx.mouseSpot(), anchors, BLUEPRINTS.railReach);
      if (from === undefined) return { refusal: "Start at a connector or a rail" };
      return { from: from };
    },
    span(from, ctx) {
      const segment = railToward(from, ctx.mouseSpot());
      if (segment === undefined) return undefined;
      return { segment: segment, tiles: railTiles(segment) };
    },
    units(placement) {
      return placement.segment.length;
    },
    draw(placement, valid, ctx) {
      const color = valid ? BUILD_LOOK.outline.free.border : BUILD_LOOK.outline.refused.border;
      drawRail(placement.segment.from, railEnd(placement.segment), ctx.tile, color);
    },
    label(placement, costText) {
      return {
        position: railEnd(placement.segment),
        text: `${placement.segment.length} tiles · ${costText}`,
      };
    },
    rules: [
      insideMap(),
      railAnchored(),
      aboveShaftBottom({
        margin: RAILS.depthMargin,
        highlightTiles: true,
        reason: `Rails go only ${RAILS.depthMargin} tiles under the shaft's bottom`,
      }),
      discovered(),
      railClearance(),
      railBranching(),
    ],
    build(placement, ctx) {
      ctx.rails.build(placement.segment);
    },
  });
}

const STRUCTURE_CONFIGS = new Map<BuildElementID, StructureBlueprintConfig>();

export function structureConfig(element: BuildElementID) {
  const config = STRUCTURE_CONFIGS.get(element);
  assert(config !== undefined, `No structure is built as element ${element}`);
  return config;
}

export function makeStructure(config: StructureBlueprintConfig, rect: Rect) {
  return new Structure({
    element: config.element,
    name: config.name,
    rect: rect,
    layer: config.layer ?? "main",
    solid: config.solid,
    oneWay: config.oneWay,
    hp: config.hp,
    returnCost: config.returnCost,
    look: config.look,
  });
}

export function structureTool(config: StructureBlueprintConfig): BuildTool {
  STRUCTURE_CONFIGS.set(config.element, config);
  const layer = config.layer ?? "main";
  const allowRails = config.allowRails ?? false;
  const rules: BuildRule<StructurePlacement>[] = [
    insideMap(),
    discovered(),
    clearSpace({ layer: layer, allowRails: allowRails }),
    dugOut(undefined, allowRails),
    ...(config.rules ?? []),
  ];
  return stamp<StructurePlacement>({
    title: config.name,
    cost: config.cost,
    rotatable: config.rotatable,
    snap: config.snap,
    oneWay: config.oneWay,
    locate(anchor, rotation, ctx) {
      const tile = ctx.tile;
      const rect: Rect = {
        x: (anchor.x + 0.5) * tile,
        y: (anchor.y + 0.5) * tile,
        w: config.size.width * tile,
        h: config.size.height * tile,
        rotation: config.rotatable ? rotation : 0,
      };
      const shape = rectShape(rect);
      return {
        rect: rect,
        tiles: tilesOfShape(shape, tile),
        spaceShape: shape,
      };
    },
    rules: rules,
    build(placement, ctx) {
      ctx.scene.spawnActor(makeStructure(config, placement.rect));
    },
  });
}

export function mineRemoveTool(): BuildTool {
  return removeTool({
    paintRemovers: [(tiles, ctx) => ctx.rails.remove(tiles)],
  });
}
