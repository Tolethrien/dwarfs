import PragmaComponent from "@pragma/component";
import Time from "@engine/time";
import Vec2 from "@axiom/vec2";
import type { BlocksID } from "../../content/blocks";
import { WORLD } from "../../sceneData";
import type World from "../../world/world";
import type { SaveIn, SaveOut } from "../../save/saveFile";

const BALLISTIC = {
  stepTiles: 0.5,
};

export interface BallisticProps {
  velocity: Position2D;
  gravity: number;
  duration: number;
  stickDuration?: number;
  stopsOn?: readonly BlocksID[];
  onStop?: (position: Position2D, block: BlocksID) => void;
  onExpire?: () => void;
}

export default class Ballistic extends PragmaComponent {
  public readonly velocity: Vec2;
  private readonly gravity: number;
  private readonly stickDuration: number;
  private readonly stopsOn: ReadonlySet<BlocksID>;
  private readonly onStop: BallisticProps["onStop"];
  private readonly onExpire: BallisticProps["onExpire"];
  private remaining: number;
  private stuck = false;
  declare private world: World;

  constructor(internal: InternalPCProps, props: BallisticProps) {
    super(internal);
    this.velocity = Vec2.create(props.velocity.x, props.velocity.y);
    this.gravity = props.gravity;
    this.remaining = props.duration;
    this.stickDuration = props.stickDuration ?? 0;
    this.stopsOn = new Set(props.stopsOn ?? []);
    this.onStop = props.onStop;
    this.onExpire = props.onExpire;
  }

  awake(): void {
    this.world = this.scene.sharedData.require(WORLD);
  }

  start(): void {
    if (this.velocity.x !== 0 || this.velocity.y !== 0) {
      this.actor.transform.setRotation(Math.atan2(this.velocity.y, this.velocity.x));
    }
  }

  // the flight it made so far: where, how fast, how long it has left
  public save(out: SaveOut) {
    out.point(this.actor.transform.getPosition());
    out.point(this.velocity);
    out.f64(this.remaining);
    out.bool(this.stuck);
  }

  public load(saved: SaveIn) {
    const position = saved.point();
    this.actor.transform.teleport(position.x, position.y);
    const velocity = saved.point();
    this.velocity.set(velocity.x, velocity.y);
    this.remaining = saved.f64();
    this.stuck = saved.bool();
  }

  public get isStopped() {
    return this.stuck;
  }

  public get timeLeft() {
    return Math.max(this.remaining, 0);
  }

  fixedUpdate(): void {
    const delta = Time.getFixedDeltaTime();
    if (delta === 0) return;

    this.remaining -= delta;
    if (this.remaining <= 0) {
      this.expire();
      return;
    }
    if (this.stuck) return;

    this.velocity.set(this.velocity.x, this.velocity.y + this.gravity * delta);
    const dx = this.velocity.x * delta;
    const dy = this.velocity.y * delta;
    const distance = Math.hypot(dx, dy);
    const origin = this.actor.transform.getPosition();

    if (distance > 0 && this.stopsOn.size > 0) {
      const maxStep = this.world.meta.tileInPixels * BALLISTIC.stepTiles;
      const steps = Math.max(1, Math.ceil(distance / maxStep));
      let prevX = origin.x;
      let prevY = origin.y;
      for (let step = 1; step <= steps; step++) {
        const fraction = step / steps;
        const sampleX = origin.x + dx * fraction;
        const sampleY = origin.y + dy * fraction;
        const tile = this.world.worldToTile({ x: sampleX, y: sampleY });
        const block = this.world.getType(tile.x, tile.y);
        if (this.stopsOn.has(block)) {
          this.actor.transform.translate(prevX - origin.x, prevY - origin.y);
          this.velocity.set(0, 0);
          this.stuck = true;
          this.remaining = this.stickDuration;
          this.onStop?.({ x: prevX, y: prevY }, block);
          if (this.remaining <= 0) this.expire();
          return;
        }
        prevX = sampleX;
        prevY = sampleY;
      }
    }

    this.actor.transform.translate(dx, dy);
    if (this.velocity.x !== 0 || this.velocity.y !== 0) {
      this.actor.transform.setRotation(Math.atan2(this.velocity.y, this.velocity.x));
    }
  }

  private expire() {
    this.onExpire?.();
    this.actor.selfDestroy();
  }
}
