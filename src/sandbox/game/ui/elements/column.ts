import Navi from "@navi/navi";
import UINode from "@navi/node";
import type { Padding } from "@navi/style";
import { auto, pw } from "@navi/units";
import { UI_THEME } from "../../content/ui";

export function column(parent: UINode, gap = UI_THEME.spacing.windowGap, padding?: Padding) {
  return Navi.append(
    new UINode({
      size: { width: pw(100), height: auto() },
      style: {
        backgroundColor: UI_THEME.colors.transparent,
        padding: padding ?? { top: 0, right: 0, bottom: 0, left: 0 },
        layout: "stack",
        direction: "col",
        alignCross: "stretch",
        gap: gap,
      },
    }),
    parent,
  );
}
