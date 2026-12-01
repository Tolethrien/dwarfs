import PragmaActor from "@pragma/actor";
import AxiomMath from "@axiom/math";
import Lamp from "../components/common/lamp";
import Ballistic from "../components/projectiles/ballistic";
import FlareEffect from "../components/projectiles/flareEffect";
import type { FlareItemData } from "../content/items";
import { SORT_ORDER } from "../content/render";

const FLARE = {
  bulbRadius: 14,
};

interface FlareProps {
  position: Position2D;
  direction: Position2D;
  power: number;
  item: FlareItemData;
}

export default class Flare extends PragmaActor {
  constructor(props: FlareProps) {
    super();
    this.transform.teleport(props.position.x, props.position.y);
    const speed = AxiomMath.lerp(props.item.speed.min, props.item.speed.max, props.power);
    this.addComponent(Ballistic, {
      velocity: { x: props.direction.x * speed, y: props.direction.y * speed },
      gravity: props.item.gravity,
      duration: props.item.duration,
      stickDuration: props.item.stickDuration,
      stopsOn: props.item.stopsOn,
    });
    this.addComponent(Lamp, {
      light: props.item.light,
      bulb: { radius: FLARE.bulbRadius, zIndex: SORT_ORDER.effects },
    });
    this.addComponent(FlareEffect, {
      revealRadius: props.item.revealRadius,
      fadeDuration: props.item.fadeDuration,
      stickDuration: props.item.stickDuration,
    });
  }
}
