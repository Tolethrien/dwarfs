import PragmaComponent from "@pragma/component";
import { Draw } from "@aurora/urp/draw/draw";
import { assert } from "@axiom/utils";
import { STRUCTURES } from "../../content/structures";
import { SORT_ORDER } from "../../content/render";
import StructurePlan from "../../gpu/structurePlan";
import { WORLD } from "../../sceneData";
import { stationConnectors } from "../../world/stationShape";
import { drawRail } from "../../world/railShape";
import Launcher from "./launcher";

interface StationLookProps {
  name: () => string;
  connectors?: boolean;
}

export default class StationLook extends PragmaComponent {
  private tile = 0;

  constructor(
    internal: InternalPCProps,
    private readonly props: StationLookProps,
  ) {
    super(internal);
  }

  awake(): void {
    this.tile = this.scene.sharedData.require(WORLD).meta.tileInPixels;
  }

  render(): void {
    const tile = this.tile;
    const plan = StructurePlan.flat(STRUCTURES.plan.line * tile);
    const look = STRUCTURES.station.look;
    const launcher = this.getSibling(Launcher);
    assert(launcher !== undefined, `StationLook needs Launcher on actor: ${this.actor.ID.description}`);
    const body = launcher.tiles;
    const center = this.actor.transform.getPosition();
    const top = center.y - (body.h * tile) / 2;
    const bottom = center.y + (body.h * tile) / 2;
    const deckWidth = this.props.connectors === false ? body.w : body.w + 1;
    Draw.rect({
      ...plan,
      position: { x: center.x - (body.w * tile) / 2, y: top, z: SORT_ORDER.buildings },
      size: { width: body.w * tile, height: body.h * tile },
      color: look.body.color,
    });
    Draw.rect({
      ...plan,
      position: {
        x: center.x - (deckWidth * tile) / 2,
        y: bottom - look.deck.height * tile,
        z: SORT_ORDER.buildings,
      },
      size: { width: deckWidth * tile, height: look.deck.height * tile },
      color: look.deck.color,
    });
    if (this.props.connectors !== false) {
      for (const at of stationConnectors(body))
        drawRail({ x: at.x, y: at.y + 1 }, { x: at.x + 1, y: at.y + 1 }, tile);
    }
    const text = look.text;
    Draw.text({
      position: {
        x: center.x - (body.w * tile) / 2,
        y: top - (text.size + text.gap) * tile,
        z: SORT_ORDER.buildings,
      },
      text: `${this.props.name()} · waiting ${launcher.queue.length}`,
      size: text.size * tile,
      color: text.color,
    });
  }
}
