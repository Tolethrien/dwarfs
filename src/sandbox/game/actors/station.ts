import PragmaActor from "@pragma/actor";
import { boxShape, type Removable } from "../build/space";
import BuildFootprint from "../components/structures/buildFootprint";
import ShaftBottom from "../components/mine/shaftBottom";
import Launcher from "../components/mine/launcher";
import StationLook from "../components/mine/stationLook";
import Lamp from "../components/common/lamp";
import Revealer from "../components/common/revealer";
import Haul from "../components/mine/haul";
import Storage from "../components/common/storage";
import { STRUCTURES } from "../content/structures";
import type { ShaftSide } from "../world/buildingShape";
import { stationFootprint } from "../world/stationShape";
import type { ResourceCost } from "../content/resources";

export const STATION = {
  manualLimit: 3,
  launcherLimit: 2,
  launcherShift: 4,
  spacing: 30,
  shift: { min: 2, max: 8, start: 2 },
};

interface StationProps {
  uuid?: string;
  name: string;
  tile: number;
  position?: Position2D;
  shaftWall?: ShaftSide;
  crack?: boolean;
  returnCost?: ResourceCost;
  removable: (station: Station) => Removable;
}

export default class Station extends PragmaActor {
  public name: string;
  public priority = 0;
  public readonly atShaft: boolean;
  public readonly shaftWall: ShaftSide | undefined;
  public readonly crack: boolean;
  public readonly isLauncher: boolean;
  // given back when it's taken down
  public readonly returnCost: ResourceCost | undefined;

  constructor(props: StationProps) {
    super(props.uuid);
    this.name = props.name;
    this.atShaft = props.position === undefined;
    this.shaftWall = props.shaftWall;
    this.crack = props.crack ?? false;
    this.returnCost = props.returnCost;
    this.isLauncher = props.shaftWall !== undefined || this.crack;
    // first: in place before the revealer discovers around it
    if (props.position) this.transform.teleport(props.position.x, props.position.y);
    else this.addComponent(ShaftBottom);
    const onWall = props.shaftWall !== undefined;
    let facing: "left" | "right" | "down" | undefined = props.shaftWall;
    if (this.crack) facing = "down";
    let bodySize: Size2D | undefined;
    if (onWall) bodySize = STRUCTURES.shaftLauncher.body;
    else if (this.crack) bodySize = STRUCTURES.crackLauncher.body;
    const launcher = this.addComponent(Launcher, {
      tile: props.tile,
      facing: facing,
      bodySize: bodySize,
    });
    const footprint = onWall ? launcher.tiles : stationFootprint(launcher.tiles);
    this.addComponent(BuildFootprint, {
      shape: boxShape(footprint),
      hitShape: boxShape(launcher.tiles),
      removable: props.removable(this),
    });
    this.addComponent(Storage);
    this.addComponent(Haul);
    this.addComponent(StationLook, { name: () => this.name, connectors: !onWall });
    this.addComponent(Lamp, { light: STRUCTURES.station.look.light });
    this.addComponent(Revealer, { radius: STRUCTURES.station.reveal });
  }
}
