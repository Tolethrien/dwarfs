import PragmaActor from "@pragma/actor";
import PragmaComponent from "@pragma/component";
import AxiomMath from "@axiom/math";
import Lamp from "../components/common/lamp";
import PilotFlight, { type PilotEndReason } from "../components/projectiles/pilotFlight";
import type { MagicBarrierItemData } from "../content/items";
import Vfx from "../systems/world/vfx";

const PROBE_POP = {
  sparks: 16,
  speed: [180, 560],
  life: [0.18, 0.38],
  flash: { seconds: 0.2, radius: 260, intensity: 2, color: [130, 225, 255, 255] as RGBA },
};

class PilotProbeBurst extends PragmaComponent {
  declare private vfx: Vfx;

  awake(): void {
    this.vfx = this.scene.getSystem(Vfx);
  }

  public pop(position: Position2D) {
    for (let spark = 0; spark < PROBE_POP.sparks; spark++) {
      const angle = AxiomMath.randomFloat(0, Math.PI * 2);
      const speed = AxiomMath.randomFloat(PROBE_POP.speed[0], PROBE_POP.speed[1]);
      this.vfx.spark({
        x: position.x,
        y: position.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: AxiomMath.randomFloat(PROBE_POP.life[0], PROBE_POP.life[1]),
        strength: 1,
        style: "pilot",
      });
    }
    this.vfx.flash({
      x: position.x,
      y: position.y,
      seconds: PROBE_POP.flash.seconds,
      radius: PROBE_POP.flash.radius,
      intensity: PROBE_POP.flash.intensity,
      color: PROBE_POP.flash.color,
      occluded: true,
    });
  }
}

interface PilotProbeProps {
  position: Position2D;
  direction: Position2D;
  power: number;
  passThrough: Box | null;
  item: MagicBarrierItemData;
  onDeploy?: (position: Position2D) => void;
}

export default class PilotProbe extends PragmaActor {
  constructor(props: PilotProbeProps) {
    super();
    this.transform.teleport(props.position.x, props.position.y);
    const burst = this.addComponent(PilotProbeBurst);
    const speed = AxiomMath.lerp(props.item.speed.min, props.item.speed.max, props.power);
    this.addComponent(PilotFlight, {
      direction: props.direction,
      speed: speed,
      turnRate: props.item.turnRate,
      duration: props.item.duration,
      warningSeconds: props.item.warningSeconds,
      hitRadius: props.item.hitRadius,
      revealRadius: props.item.revealRadius,
      passThrough: props.passThrough,
      onEnd: (pos: Position2D, _reason: PilotEndReason) => {
        burst.pop(pos);
        props.onDeploy?.(pos);
      },
    });
    this.addComponent(Lamp, { light: props.item.light });
  }
}
