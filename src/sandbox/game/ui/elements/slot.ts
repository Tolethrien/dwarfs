import Navi from "@navi/navi";
import UINode, { NodeProps } from "@navi/node";
import UIText from "@navi/elements/text";
import { auto, px } from "@navi/units";
import { COLOR } from "@axiom/color";
import { UI_SHEET, UI_THEME } from "../../content/ui";
import { badge } from "./badge";
import { buttonProps, fillButton, UIButton } from "./button";
import { MenuItem } from "./contextMenu";
import { TextContent, textSource } from "./text";
import { tooltip } from "./tooltip";

const SLOT_AMOUNT = {
  textSize: 13,
  textOutline: 2,
  bottomOffset: 2,
};

export interface SlotOptions {
  icon?: Crop;
  label?: TextContent;
  amount?: TextContent;
  amountSize?: number;
  amountColor?: () => RGBA | undefined;
  count?: () => number;
  size?: number;
  iconSize?: number;
  // read every frame: picking a slot must not rebuild it, or the double click is lost
  selected?: () => boolean;
  empty?: boolean;
  locked?: boolean;
  click?: () => void;
  // a double click runs click first, then this (the first click is a click on its own)
  doubleClick?: () => void;
  menu?: () => MenuItem[];
  tooltip?: TextContent;
  tag?: string;
}

export class UISlot extends UIButton {
  private frame: UINode | undefined;
  private isSelected = false;

  constructor(
    public readonly options: SlotOptions,
    props: NodeProps,
  ) {
    super(options.click ?? (() => {}), props);
  }

  public setFrame(frame: UINode) {
    this.frame = frame;
    frame.motion.alpha = 0;
  }

  public contentChanged() {
    const selected = this.options.selected?.() ?? false;
    if (selected === this.isSelected || !this.frame) return false;
    this.isSelected = selected;
    this.frame.motion.alpha = selected ? 1 : 0;
    return false;
  }
}

export function slot(parent: UINode, options: SlotOptions) {
  const look = {
    icon: options.icon,
    iconSize: options.iconSize ?? UI_THEME.slot.iconSize,
    disabled: options.empty || options.locked,
    sprite: "dark" as const,
  };
  const sheet = UI_SHEET.slot;
  const props = buttonProps(look);
  const size = px(options.size ?? UI_THEME.slot.size);
  props.minSize = { width: size, height: size };
  props.style = {
    ...props.style,
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    backgroundColor: options.empty ? UI_THEME.paper.pressTint : COLOR.WHITE,
    backgroundImage: UI_SHEET.image,
    backgroundImageCrop: sheet.crop,
    backgroundImageSlice: sheet.slice,
    alignMain: "center",
  };
  const node = new UISlot(options, props);
  if (options.tag) node.tags.add(options.tag);
  Navi.append(node, parent);
  fillButton(node, options.label ?? "", look);
  if (options.amount !== undefined) amountLabel(node, options.amount, options.amountSize, options.amountColor);
  if (options.selected) node.setFrame(selectionFrame(node));
  if (options.count) badge(node, options.count);
  if (options.tooltip !== undefined) tooltip(node, options.tooltip);
  return node;
}

class SlotAmount extends UIText {
  constructor(
    source: () => string,
    private readonly color: (() => RGBA | undefined) | undefined,
    props: NodeProps,
  ) {
    super(source, props);
  }

  public tick() {
    if (this.color) this.style.textColor = this.color() ?? UI_THEME.paper.inkCream;
  }
}

function amountLabel(node: UISlot, content: TextContent, size = SLOT_AMOUNT.textSize, color?: () => RGBA | undefined) {
  Navi.append(
    new SlotAmount(textSource(content), color, {
      position: { x: px(0), y: px(SLOT_AMOUNT.bottomOffset) },
      size: { width: auto(), height: auto() },
      input: "none",
      style: {
        overlay: true,
        anchorX: "center",
        anchorY: "end",
        textColor: UI_THEME.paper.inkCream,
        textSize: size,
        textOutline: { width: SLOT_AMOUNT.textOutline, color: UI_THEME.colors.textOutline },
      },
    }),
    node,
  );
}

function selectionFrame(node: UISlot) {
  return Navi.append(
    new UINode({
      input: "none",
      style: {
        overlay: true,
        anchorX: "stretch",
        anchorY: "stretch",
        backgroundColor: UI_THEME.colors.transparent,
        outline: {
          width: UI_THEME.slot.frame,
          color: UI_THEME.colors.slotFrame,
        },
        rounded: UI_THEME.radius.button,
      },
    }),
    node,
  );
}
