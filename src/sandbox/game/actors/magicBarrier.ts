import PragmaActor from "@pragma/actor";
import BarrierField from "../components/mine/barrierField";

interface MagicBarrierProps {
  position: Position2D;
  radius: number;
  durationHours: number;
}

export default class MagicBarrier extends PragmaActor {
  constructor(props: MagicBarrierProps) {
    super();
    this.transform.teleport(props.position.x, props.position.y);
    this.addComponent(BarrierField, {
      radius: props.radius,
      durationHours: props.durationHours,
    });
  }
}
