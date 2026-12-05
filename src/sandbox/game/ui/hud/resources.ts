import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto } from "@navi/units";
import { COLOR } from "@axiom/color";
import { formatAmount, formatShortAmount, RESOURCES, ResourcesID } from "../../content/resources";
import { t } from "../../content/locales";
import { UI_SHEET, UI_THEME } from "../../content/ui";
import { hudSlot } from "../hud";
import { button, runClicked } from "../elements/button";
import { slot } from "../elements/slot";

const RESOURCES_HUD = {
  maxPins: 9,
  defaultPins: [ResourcesID.stone] as readonly ResourcesID[],
  padding: { top: 8, right: 14, bottom: 8, left: 14 },
  gap: 5,
  slotSize: 36,
  iconSize: 24,
  amountSize: 11,
};

export default class ResourcesHud {
  private readonly panel: UINode;
  private readonly pinsRow: UINode;
  private readonly pins: ResourcesID[] = [];
  private onOpenStorage: (() => void) | undefined;

  constructor(private readonly amountOf: (id: ResourcesID) => number, onOpenStorage?: () => void) {
    this.onOpenStorage = onOpenStorage;
    for (const id of RESOURCES_HUD.defaultPins) {
      if (this.amountOf(id) > 0) this.pins.push(id);
    }
    const bar = UI_SHEET.hudBarLongB;
    this.panel = Navi.append(
      new UINode({
        size: { width: auto(), height: auto() },
        style: {
          backgroundColor: COLOR.WHITE,
          backgroundImage: UI_SHEET.image,
          backgroundImageCrop: bar.crop,
          backgroundImageSlice: bar.slice,
          padding: RESOURCES_HUD.padding,
          layout: "stack",
          direction: "row",
          alignCross: "center",
          gap: RESOURCES_HUD.gap,
        },
      }),
      hudSlot("topLeft"),
    );
    this.panel.tags.add("hud:resources");
    this.addSlot(this.panel, ResourcesID.beer);
    this.pinsRow = Navi.append(
      new UINode({
        size: { width: auto(), height: auto() },
        input: "none",
        style: {
          backgroundColor: UI_THEME.colors.transparent,
          layout: "stack",
          direction: "row",
          alignCross: "center",
          gap: RESOURCES_HUD.gap,
        },
      }),
      this.panel,
    );
    button(this.panel, () => t("ui", "storage.title"), () => this.onOpenStorage?.(), {
      tag: "hud:storage",
      sprite: "dark",
      compact: true,
    });
    this.rebuildPins();
  }

  public get maxPins() {
    return RESOURCES_HUD.maxPins;
  }

  public get pinned(): readonly ResourcesID[] {
    return this.pins;
  }

  public setStorageHandler(handler: () => void) {
    this.onOpenStorage = handler;
  }

  public isPinned(id: ResourcesID) {
    return this.pins.includes(id);
  }

  public pin(id: ResourcesID) {
    if (id === ResourcesID.beer || this.isPinned(id)) return false;
    if (this.pins.length >= RESOURCES_HUD.maxPins) return false;
    this.pins.push(id);
    this.rebuildPins();
    return true;
  }

  public setPins(ids: readonly ResourcesID[]) {
    this.pins.length = 0;
    this.pins.push(...ids);
    this.rebuildPins();
  }

  public togglePin(id: ResourcesID) {
    if (id === ResourcesID.beer) return false;
    const index = this.pins.indexOf(id);
    if (index >= 0) {
      this.pins.splice(index, 1);
      this.rebuildPins();
      return false;
    }
    return this.pin(id);
  }

  public update() {
    runClicked(this.panel);
  }

  private rebuildPins() {
    Navi.clear(this.pinsRow);
    for (const id of this.pins) this.addSlot(this.pinsRow, id);
    Navi.markLayoutDirty();
  }

  private addSlot(parent: UINode, id: ResourcesID) {
    slot(parent, {
      icon: RESOURCES[id].icon,
      size: RESOURCES_HUD.slotSize,
      iconSize: RESOURCES_HUD.iconSize,
      amount: () => formatShortAmount(this.amountOf(id)),
      amountSize: RESOURCES_HUD.amountSize,
      amountColor: () => (this.amountOf(id) < 0 ? UI_THEME.colors.lacking : undefined),
      tooltip: () => `${RESOURCES[id].name}\n${formatAmount(id, this.amountOf(id))}`,
    });
  }
}
