import PragmaComponent from "@pragma/component";
import { Draw } from "@aurora/urp/draw/draw";
import AxiomColor, { COLOR } from "@axiom/color";
import AxiomMath from "@axiom/math";
import { assert } from "@axiom/utils";
import type Dwarf from "../../actors/dwarf";
import type { SpecialBeerID } from "../../content/beers";
import { STRUCTURES } from "../../content/structures";
import { SORT_ORDER } from "../../content/render";
import Roster from "../../systems/dwarfs/roster";
import Ball from "../dwarfs/ball";
import Storage from "../common/storage";
import Drinker from "../dwarfs/drinker";
import Shift from "../dwarfs/shift";

export const LAUNCHER = {
  shotCone: AxiomMath.degToRad(50),
  maxBoost: 3,
  sling: { fullPull: 300, deadzone: 12 },
  aim: {
    length: 600,
    gap: 30,
    dot: 5,
    end: 12,
    alpha: { near: 230, far: 90 },
    weak: COLOR.WHITE,
    strong: COLOR.RED,
  },
};

export interface Waiting {
  dwarf: Dwarf;
  hours: number;
  beer: SpecialBeerID | undefined;
}

export interface LaunchAim {
  direction: Position2D;
  power: number;
}

export type LauncherFacing = "left" | "right" | "down";

interface LauncherProps {
  tile: number;
  facing?: LauncherFacing;
  bodySize?: Size2D;
}

export default class Launcher extends PragmaComponent {
  public readonly queue: Waiting[] = [];
  private aim: LaunchAim | null = null;
  // known before awake: a station built this frame wakes up in the next one, its tiles are asked
  // for already
  private readonly tile: number;
  private readonly facing: LauncherFacing | undefined;
  private readonly bodySize: Size2D;
  declare private roster: Roster;

  constructor(internal: InternalPCProps, props: LauncherProps) {
    super(internal);
    this.tile = props.tile;
    this.facing = props.facing;
    this.bodySize = props.bodySize ?? STRUCTURES.station.look.body;
  }

  awake(): void {
    this.roster = this.scene.getSystem(Roster);
  }

  public enqueue(dwarf: Dwarf, hours: number, beer: SpecialBeerID | undefined) {
    this.queue.push({ dwarf: dwarf, hours: hours, beer: beer });
  }

  public waiting(dwarf: Dwarf) {
    return this.queue.find((entry) => entry.dwarf === dwarf);
  }

  public remove(dwarf: Dwarf) {
    const index = this.queue.findIndex((entry) => entry.dwarf === dwarf);
    if (index !== -1) this.queue.splice(index, 1);
  }

  // the station's body in tiles, solid: the shot goes through it, the ball bounces off it after
  public get tiles(): Box {
    const center = this.actor.transform.getPosition();
    const body = this.bodySize;
    const tile = this.tile;
    return {
      x: Math.round(center.x / tile - body.width / 2),
      y: Math.round(center.y / tile - body.height / 2),
      w: body.width,
      h: body.height,
    };
  }

  public contains(point: Position2D) {
    const center = this.actor.transform.getPosition();
    const body = this.bodySize;
    const tile = this.tile;
    return (
      Math.abs(point.x - center.x) <= (body.width * tile) / 2 &&
      Math.abs(point.y - center.y) <= (body.height * tile) / 2
    );
  }

  public pull(from: Position2D, to: Position2D, free = false) {
    const x = from.x - to.x;
    const y = from.y - to.y;
    const length = Math.hypot(x, y);
    const sling = LAUNCHER.sling;
    if (length < sling.deadzone) {
      this.aim = null;
      return;
    }
    if (free) {
      this.aim = {
        direction: { x: x / length, y: y / length },
        power: Math.min(length / sling.fullPull, 1),
      };
      return;
    }
    if (this.facing === "down") {
      const angle = AxiomMath.clamp(Math.atan2(x, Math.max(0, y)), -LAUNCHER.shotCone, LAUNCHER.shotCone);
      this.aim = {
        direction: { x: Math.sin(angle), y: Math.cos(angle) },
        power: Math.min(length / sling.fullPull, 1),
      };
      return;
    }
    let side = x >= 0 ? 1 : -1;
    if (this.facing === "left") side = -1;
    else if (this.facing === "right") side = 1;
    const horizontal = this.facing === undefined ? Math.abs(x) : Math.max(0, x * side);
    const angle = AxiomMath.clamp(Math.atan2(y, horizontal), -LAUNCHER.shotCone, LAUNCHER.shotCone);
    this.aim = {
      direction: { x: side * Math.cos(angle), y: Math.sin(angle) },
      power: Math.min(length / sling.fullPull, 1),
    };
  }

  public takeAim(): LaunchAim | null {
    const aim = this.aim;
    this.aim = null;
    return aim;
  }

  public release() {
    const aim = this.takeAim();
    const next = this.queue[0];
    if (!aim || !next) return;
    this.queue.shift();
    this.fire(next, aim);
  }

  public dropAim() {
    this.aim = null;
  }

  private fire(next: Waiting, aim: LaunchAim) {
    const dwarf = next.dwarf;
    const shift = dwarf.getComponent(Shift);
    assert(shift !== undefined, `Dwarf ${dwarf.name} has no Shift`);
    shift.begin(next.hours);
    if (next.beer !== undefined) {
      const drinker = dwarf.getComponent(Drinker);
      assert(drinker !== undefined, `Dwarf ${dwarf.name} has no Drinker`);
      drinker.pour(next.beer);
    }
    const ball = dwarf.getComponent(Ball);
    assert(ball !== undefined, `Dwarf ${dwarf.name} has no Ball`);
    const storage = this.getSibling(Storage);
    assert(storage !== undefined, `Launcher needs Storage on actor: ${this.actor.ID.description}`);
    ball.launch(aim.direction, AxiomMath.lerp(1, LAUNCHER.maxBoost, aim.power), this.tiles, storage);
    const center = this.actor.transform.getPosition();
    // teleport, so the render doesn't sweep from where it was last time
    dwarf.transform.teleport(center.x, center.y);
    this.scene.spawnActor(dwarf);
    this.roster.deploy(dwarf);
  }

  render(): void {
    if (this.aim) this.drawAim(this.actor.transform.getPosition(), this.aim);
  }

  private drawAim(center: Position2D, aim: LaunchAim) {
    const dots = LAUNCHER.aim;
    const z = SORT_ORDER.effects;
    const color = AxiomColor.lerpRGBA(dots.weak, dots.strong, aim.power);
    for (let distance = dots.gap; distance < dots.length; distance += dots.gap) {
      const alpha = AxiomMath.lerp(dots.alpha.near, dots.alpha.far, distance / dots.length);
      Draw.circle({
        position: {
          x: center.x + aim.direction.x * distance,
          y: center.y + aim.direction.y * distance,
          z: z,
        },
        radius: dots.dot,
        color: AxiomColor.withAlpha(color, alpha),
      });
    }
    Draw.circle({
      position: {
        x: center.x + aim.direction.x * dots.length,
        y: center.y + aim.direction.y * dots.length,
        z: z,
      },
      radius: dots.end,
      color: AxiomColor.withAlpha(color, dots.alpha.near),
    });
  }
}
