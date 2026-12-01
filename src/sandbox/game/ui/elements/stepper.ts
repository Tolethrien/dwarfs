import UINode from "@navi/node";
import InputManager from "@engine/inputManager";
import { KEY_GROUP } from "@engine/keys";
import { UI_THEME } from "../../content/ui";
import { button } from "./button";
import { row } from "./row";
import { text, TextContent } from "./text";
import { tooltip } from "./tooltip";

const STEPPER = {
  shiftMultiplier: 10,
};

export interface StepperOptions {
  tag?: string;
  minusTag?: string;
  plusTag?: string;
  paper?: boolean;
  disabled?: boolean;
}

export function stepper(
  parent: UINode,
  title: TextContent,
  value: TextContent,
  change: (step: number) => void,
  options: StepperOptions = {},
) {
  const line = row(parent, { align: "between" });
  if (options.tag) line.tags.add(options.tag);
  const isPaper = options.paper ?? true;
  const textLook = isPaper ? { color: UI_THEME.paper.ink } : {};
  text(line, title, textLook);
  const controls = row(line, { fit: true });
  const stepOf = (direction: -1 | 1) =>
    direction * (InputManager.isAnyKeyHold(KEY_GROUP.shift) ? STEPPER.shiftMultiplier : 1);
  let minus: UINode;
  let plus: UINode;
  if (isPaper) {
    minus = button(controls, "", () => change(stepOf(-1)), {
      tag: options.minusTag,
      sprite: "minus",
      disabled: options.disabled,
    });
    text(controls, value, textLook);
    plus = button(controls, "", () => change(stepOf(1)), {
      tag: options.plusTag,
      sprite: "plus",
      disabled: options.disabled,
    });
  } else {
    minus = button(controls, "-", () => change(stepOf(-1)), { tag: options.minusTag, disabled: options.disabled });
    text(controls, value);
    plus = button(controls, "+", () => change(stepOf(1)), { tag: options.plusTag, disabled: options.disabled });
  }
  tooltip(minus, `Shift + click: -${STEPPER.shiftMultiplier}`);
  tooltip(plus, `Shift + click: +${STEPPER.shiftMultiplier}`);
  return line;
}
