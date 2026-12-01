import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto } from "@navi/units";
import { COLOR } from "@axiom/color";
import Time from "@engine/time";
import type Calendar from "../../systems/core/calendar";
import { UI_SHEET, UI_THEME } from "../../content/ui";
import { hudSlot, pinHudSlot } from "../hud";
import { text } from "../elements/text";
import { row } from "../elements/row";
import { button, runClicked, type UIButton } from "../elements/button";

export const CLOCK_UI = {
  speeds: [1, 2, 5, 25],
  textSize: 19,
  gap: 8,
  speedGap: 5,
  padding: { top: 10, right: 15, bottom: 10, left: 19 },
  dimAlpha: 0.25,
};

export default class ClockHud {
  private readonly panel: UINode;
  private readonly date: UINode;
  private readonly pause: UIButton;
  private readonly speeds = new Map<number, UIButton>();

  constructor(calendar: Calendar) {
    const bar = UI_SHEET.hudBarLongA;
    this.panel = Navi.append(
      new UINode({
        size: { width: auto(), height: auto() },
        style: {
          backgroundColor: COLOR.WHITE,
          backgroundImage: UI_SHEET.image,
          backgroundImageCrop: bar.crop,
          backgroundImageSlice: bar.slice,
          padding: CLOCK_UI.padding,
          layout: "stack",
          direction: "row",
          alignCross: "center",
          gap: CLOCK_UI.gap,
        },
      }),
      hudSlot("topCenter"),
    );
    this.panel.tags.add("hud:clock");
    this.date = text(this.panel, () => calendar.dateText, {
      color: UI_THEME.paper.inkCream,
      size: CLOCK_UI.textSize,
      font: UI_THEME.font.display,
    });
    const speeds = row(this.panel, { fit: true, gap: CLOCK_UI.speedGap });
    this.pause = button(speeds, "II", () => Time.setPaused(!Time.getPaused()), {
      tag: "clock:pause",
      sprite: "dark",
      compact: true,
      selected: () => Time.getPaused(),
    });
    for (const option of CLOCK_UI.speeds) {
      const speedButton = button(speeds, `x${option}`, () => this.select(option), {
        tag: `clock:speed${option}`,
        sprite: "dark",
        compact: true,
        selected: () => !Time.getPaused() && option === Time.getTimeSpeed(),
      });
      this.speeds.set(option, speedButton);
    }
    this.select(1);
  }

  public update() {
    runClicked(this.panel);
  }

  public setRestricted(allowed: ReadonlySet<number> | undefined) {
    const dim = CLOCK_UI.dimAlpha;
    if (allowed === undefined) {
      this.date.motion.alpha = 1;
      this.pause.input = "absorb";
      this.pause.motion.alpha = 1;
      for (const speedButton of this.speeds.values()) {
        speedButton.input = "absorb";
        speedButton.motion.alpha = 1;
      }
      pinHudSlot("topCenter", false);
      return;
    }
    this.date.motion.alpha = dim;
    this.pause.input = "disabled";
    this.pause.motion.alpha = dim;
    for (const [option, speedButton] of this.speeds) {
      const enabled = allowed.has(option);
      speedButton.input = enabled ? "absorb" : "disabled";
      speedButton.motion.alpha = enabled ? 1 : dim;
    }
    pinHudSlot("topCenter", true);
  }

  private select(speed: number) {
    Time.setPaused(false);
    Time.setTimeSpeed(speed);
  }
}
