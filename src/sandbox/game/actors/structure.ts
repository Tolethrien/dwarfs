import PragmaActor from "@pragma/actor";
import { scaleCost } from "../build/build";
import { rectShape, type BuildLayer } from "../build/space";
import type { ResourceCost } from "../content/resources";
import BuildFootprint from "../components/structures/buildFootprint";
import Durability from "../components/structures/durability";
import RectLook, { type RectLookStyle } from "../components/structures/rectLook";
import SolidBody from "../components/structures/solidBody";

export interface StructureProps {
  name: string;
  rect: Rect;
  layer?: BuildLayer;
  solid?: boolean;
  oneWay?: boolean;
  hp?: number;
  look?: RectLookStyle;
  removable?: boolean;
  returnCost?: ResourceCost;
}

export default class Structure extends PragmaActor {
  public readonly name: string;

  constructor(props: StructureProps) {
    super();
    this.name = props.name;
    this.transform.teleport(props.rect.x, props.rect.y);
    const returnCost = props.returnCost;
    this.addComponent(BuildFootprint, {
      layer: props.layer ?? "main",
      shape: rectShape({ ...props.rect }),
      removable:
        props.removable === false
          ? undefined
          : {
              label: () => this.name,
              refund: returnCost
                ? () => {
                    const durability = this.getComponent(Durability);
                    const ratio = durability ? durability.hp / durability.maxHp : 1;
                    return scaleCost(returnCost, ratio);
                  }
                : undefined,
              remove: () => {
                this.events.emit("broken", undefined);
                this.selfDestroy();
              },
            },
    });
    if (props.solid) this.addComponent(SolidBody, { rect: props.rect, oneWay: props.oneWay, kind: props.name }); // telemetry: body kind
    if (props.hp !== undefined) this.addComponent(Durability, { maxHp: props.hp });
    if (props.look !== undefined) this.addComponent(RectLook, { rect: props.rect, look: props.look, oneWay: props.oneWay });
  }
}
