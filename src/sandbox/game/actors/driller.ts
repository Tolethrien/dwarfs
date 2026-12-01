import PragmaActor from "@pragma/actor";
import Lamp from "../components/common/lamp";
import DrillFlight from "../components/projectiles/drillFlight";
import type { DrillerItemData } from "../content/items";

interface DrillerProps {
  position: Position2D;
  direction: Position2D;
  passThrough: Box | null;
  item: DrillerItemData;
}

export default class Driller extends PragmaActor {
  constructor(props: DrillerProps) {
    super();
    this.transform.teleport(props.position.x, props.position.y);
    this.addComponent(DrillFlight, {
      direction: props.direction,
      speed: props.item.speed,
      duration: props.item.duration,
      carveRadius: props.item.carveRadius,
      stopRadius: props.item.stopRadius,
      revealRadius: props.item.revealRadius,
      passThrough: props.passThrough,
    });
    this.addComponent(Lamp, { light: props.item.light });
  }
}
