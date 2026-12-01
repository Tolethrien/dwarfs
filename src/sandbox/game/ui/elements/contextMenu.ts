import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto, ph, pw, px } from "@navi/units";
import InputManager from "@engine/inputManager";
import { KEY } from "@engine/keys";
import { UI_THEME } from "../../content/ui";
import { button, UIButton } from "./button";
import { placeBeside } from "./place";
import { TextContent } from "./text";
import { tooltip } from "./tooltip";
import { panelStyle } from "./panel";
import { scrollBar } from "./scrollList";

export interface MenuItem {
  label: string;
  run: () => void;
  disabled?: boolean;
  selected?: boolean;
  tooltip?: TextContent;
}
export interface MenuPlacement {
  offset?: number;
  minWidth?: number;
}

class UIMenu extends UINode {
  public readonly list: UINode;
  private settledHeight = -1;

  constructor(
    private readonly at: Position2D,
    private readonly offset: number,
    minWidth: number,
    scrolls: boolean,
  ) {
    const menu = UI_THEME.menu;
    super({
      size: { width: auto(), height: auto() },
      style: {
        ...panelStyle("small"),
        zIndex: menu.zIndex,
        padding: menu.padding,
        layout: "stack",
        direction: "row",
        alignCross: "stretch",
        gap: menu.gap,
      },
    });
    const sides = menu.padding.left + menu.padding.right;
    const bar = scrolls ? menu.barWidth + menu.gap : 0;
    this.list = new UINode({
      size: { width: auto(), height: auto() },
      minSize: { width: px(minWidth / Navi.getScale - sides - bar) },
      style: {
        backgroundColor: UI_THEME.colors.transparent,
        layout: "stack",
        direction: "col",
        alignCross: "stretch",
        gap: menu.gap,
        overflowY: "scroll",
      },
    });
    // hidden until its size settles, otherwise it shows up on one side and jumps to the other
    this.motion.alpha = 0;
  }

  // moving it is pure UI, so tick is fine here
  public tick() {
    const height = this.list.contentSize.height;
    if (height === 0 || height !== this.settledHeight) {
      this.settledHeight = height;
      return;
    }
    const scale = Navi.getScale;
    const padding = this.style.padding;
    const frame = (padding.top + padding.bottom) * scale;
    const gap = this.offset * scale;
    const below = Navi.root.pixelBox.h - this.at.y - gap - frame;
    const above = this.at.y - gap - frame;
    const listed = Math.min(height, this.visibleHeight());
    const room = listed <= below ? below : Math.max(below, above);
    const shown = Math.min(listed, room);
    if (this.list.maxSize.height?.value !== shown / scale) {
      this.list.maxSize.height = px(shown / scale);
      Navi.markLayoutDirty();
    }
    placeBeside(this, this.at, this.offset, shown + frame);
    this.motion.alpha = 1;
  }

  private visibleHeight() {
    const items = this.list.children;
    const count = UI_THEME.menu.visibleItems;
    if (items.length <= count) return Infinity;
    const first = items[0].pixelBox;
    const last = items[count - 1].pixelBox;
    return last.y + last.h - first.y;
  }
}

const MENU = {
  node: undefined as UIMenu | undefined,
  // takes every click outside the menu, so nothing under it fires
  backdrop: undefined as UINode | undefined,
  owner: undefined as object | undefined,
};

export function openMenu(
  owner: object,
  items: MenuItem[],
  at: Position2D,
  placement: MenuPlacement = {},
) {
  closeMenu();
  MENU.backdrop = Navi.append(
    new UINode({
      size: { width: pw(100), height: ph(100) },
      input: "absorb",
      style: {
        backgroundColor: UI_THEME.colors.transparent,
        zIndex: UI_THEME.menu.zIndex,
      },
    }),
  );
  const scrolls = items.length > UI_THEME.menu.visibleItems;
  const node = new UIMenu(
    { x: at.x, y: at.y },
    placement.offset ?? UI_THEME.menu.offset,
    placement.minWidth ?? 0,
    scrolls,
  );
  Navi.append(node);
  Navi.append(node.list, node);
  if (scrolls)
    scrollBar(node, node.list, { width: px(UI_THEME.menu.barWidth), height: auto() });
  for (const item of items) {
    const entry = button(node.list, item.label, item.run, {
      disabled: item.disabled,
      selected: item.selected,
      sprite: "paper",
    });
    if (item.tooltip !== undefined) tooltip(entry, item.tooltip);
  }
  MENU.node = node;
  MENU.owner = owner;
}

export function closeMenu() {
  if (!MENU.node) return;
  Navi.remove(MENU.node, Navi.root);
  if (MENU.backdrop) Navi.remove(MENU.backdrop, Navi.root);
  MENU.node = undefined;
  MENU.backdrop = undefined;
  MENU.owner = undefined;
}

export function closeMenuOf(owner: object) {
  if (MENU.owner === owner) closeMenu();
}

export function updateMenu(owner: object) {
  const menu = MENU.node;
  const backdrop = MENU.backdrop;
  if (!menu || !backdrop || MENU.owner !== owner) return false;
  const clicked = Navi.getClicked;
  if (clicked instanceof UIButton && clicked.isDescendantOf(menu)) {
    closeMenu();
    clicked.run();
    return true;
  }
  const closes =
    backdrop.clicked ||
    backdrop.rightClicked ||
    InputManager.isKeyPressed(KEY.escape);
  if (closes) closeMenu();
  return true;
}
