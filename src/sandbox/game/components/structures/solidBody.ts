import PragmaComponent from "@pragma/component";
import type Ball from "../dwarfs/ball";
import BallPhysics from "../../systems/world/ballPhysics";
import type { Hit } from "../../systems/world/terrain";
import Durability from "./durability";

export interface BodyHit {
  readonly ball: Ball;
  readonly hit: Hit;
}

export interface SolidBodyProps {
  rect: Rect;
  passThrough?: boolean;
  oneWay?: boolean;
  // telemetry: what the ball bounced off, for the session recording
  kind?: string;
}

export default class SolidBody extends PragmaComponent {
  public readonly rect: Rect;
  private readonly passThrough: boolean;
  private readonly oneWay: boolean;
  private readonly kind: string | undefined; // telemetry: body kind
  private physics: BallPhysics | undefined;
  private registered = false;

  constructor(internal: InternalPCProps, props: SolidBodyProps) {
    super(internal);
    this.rect = { ...props.rect };
    this.passThrough = props.passThrough ?? false;
    this.oneWay = props.oneWay ?? false;
    this.kind = props.kind; // telemetry: body kind
  }

  awake(): void {
    this.physics = this.scene.getSystem(BallPhysics);
    this.onActorEvent("broken", () => this.unregister());
    this.registered = true;
    const durability = this.actor.getComponent(Durability);
    const passNormalX = -Math.sin(this.rect.rotation);
    const passNormalY = Math.cos(this.rect.rotation);
    this.physics.registerBody({
      id: this.actor.ID,
      rect: this.rect,
      kind: this.kind, // telemetry: body kind
      shouldBlock: this.oneWay
        ? (ball) => {
            if (ball.velocity.x * passNormalX + ball.velocity.y * passNormalY >= 0) return false;
            const position = ball.actor.transform.getPosition();
            return (position.x - this.rect.x) * passNormalX + (position.y - this.rect.y) * passNormalY >= 0;
          }
        : undefined,
      onHit: (ball, hit) => {
        this.emitActorEvent<BodyHit>("hit", { ball: ball, hit: hit });
        return this.passThrough;
      },
      onDrill: durability
        ? () => {
            durability.damage(durability.hp);
            return true;
          }
        : undefined,
    });
  }

  destroy(): void {
    this.unregister();
  }

  private unregister() {
    if (!this.registered) return;
    this.registered = false;
    this.physics?.unregisterBody(this.actor.ID);
  }
}
