import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto, pw } from "@navi/units";
import {
  formatAmount,
  formatShortAmount,
  RESOURCE_CATEGORIES,
  RESOURCE_IDS,
  ResourceCategory,
  RESOURCES,
  type ResourcesID,
} from "../content/resources";
import { t } from "../content/locales";
import { UI_THEME } from "../content/ui";
import { header } from "./elements/header";
import { slot } from "./elements/slot";
import { tabs } from "./elements/tabs";
import { text } from "./elements/text";
import { toast } from "./elements/toast";
import { UIWindow } from "./elements/window";

type StorageTab = "materials" | "consumables" | "equipment";

const STORAGE_UI = {
  width: 440,
  height: 550,
  columns: 8,
  slotSize: 44,
  iconSize: 28,
  amountSize: 12,
  gap: 5,
  sectionSlots: 24,
  fullSlots: 56,
};

function storageTabs() {
  return [
    { id: "materials" as const, title: t("ui", "storage.tabs.materials") },
    { id: "consumables" as const, title: t("ui", "storage.tabs.consumables") },
    { id: "equipment" as const, title: t("ui", "storage.tabs.equipment") },
  ];
}

export interface StorageActions {
  amountOf: (id: ResourcesID) => number;
  pinnedCount: () => number;
  maxPins: number;
  isPinned: (id: ResourcesID) => boolean;
  togglePin: (id: ResourcesID) => boolean;
}

export default class StorageUI {
  private readonly window = new UIWindow({
    kind: "docked",
    slot: "center",
    width: STORAGE_UI.width,
    height: STORAGE_UI.height,
    title: () => t("ui", "storage.title"),
    tag: "window:storage",
  });
  private tab: StorageTab = "materials";
  private body: UINode | undefined;
  private presenceMask = 0;

  constructor(private readonly actions: StorageActions) {}

  public open() {
    if (this.window.isOpen) return;
    this.build(this.window.open());
  }

  public close() {
    this.window.close();
    this.body = undefined;
  }

  public toggle() {
    if (this.window.isOpen) this.close();
    else this.open();
  }

  public update() {
    if (!this.window.isOpen) return;
    this.window.update();
    const mask = this.computePresenceMask();
    if (mask !== this.presenceMask) {
      this.presenceMask = mask;
      this.rebuildBody();
    }
  }

  private build(parent: UINode) {
    tabs(
      parent,
      storageTabs(),
      () => this.tab,
      (picked) => {
        if (picked === this.tab) return;
        this.tab = picked;
        this.rebuildBody();
      },
    );
    text(
      parent,
      () => t("ui", "storage.pinnedHint", { count: this.actions.pinnedCount(), max: this.actions.maxPins }),
      { color: UI_THEME.colors.muted },
    );
    this.body = Navi.append(
      new UINode({
        size: { width: pw(100), height: auto() },
        style: {
          backgroundColor: UI_THEME.colors.transparent,
          layout: "stack",
          direction: "col",
          alignCross: "stretch",
          gap: UI_THEME.spacing.windowGap,
        },
      }),
      parent,
    );
    this.presenceMask = this.computePresenceMask();
    this.rebuildBody();
  }

  private rebuildBody() {
    if (!this.body) return;
    Navi.clear(this.body);
    if (this.tab === "materials") {
      this.buildSection(this.body, RESOURCE_CATEGORIES[ResourceCategory.materials], ResourceCategory.materials);
      this.buildSection(this.body, RESOURCE_CATEGORIES[ResourceCategory.raw], ResourceCategory.raw);
    } else if (this.tab === "consumables") {
      this.buildGrid(this.body, this.presentIn(ResourceCategory.consumables), STORAGE_UI.fullSlots);
    } else {
      this.buildGrid(this.body, [], STORAGE_UI.fullSlots);
    }
    Navi.markLayoutDirty();
  }

  private buildSection(parent: UINode, title: string, category: ResourceCategory) {
    header(parent, title);
    this.buildGrid(parent, this.presentIn(category), STORAGE_UI.sectionSlots);
  }

  private presentIn(category: ResourceCategory) {
    return RESOURCE_IDS.filter(
      (id) => RESOURCES[id].category === category && this.actions.amountOf(id) > 0,
    );
  }

  private buildGrid(parent: UINode, ids: ResourcesID[], minSlots: number) {
    const total = Math.max(minSlots, Math.ceil(ids.length / STORAGE_UI.columns) * STORAGE_UI.columns);
    const cells = Navi.append(
      new UINode({
        size: { width: pw(100), height: auto() },
        style: {
          backgroundColor: UI_THEME.colors.transparent,
          layout: "grid",
          direction: "row",
          gridCount: STORAGE_UI.columns,
          gap: STORAGE_UI.gap,
          gapCross: STORAGE_UI.gap,
        },
      }),
      parent,
    );
    for (let index = 0; index < total; index++) {
      const id = ids[index];
      if (id !== undefined) this.addSlot(cells, id);
      else slot(cells, { empty: true, size: STORAGE_UI.slotSize });
    }
  }

  private addSlot(parent: UINode, id: ResourcesID) {
    slot(parent, {
      icon: RESOURCES[id].icon,
      size: STORAGE_UI.slotSize,
      iconSize: STORAGE_UI.iconSize,
      amount: () => formatShortAmount(this.actions.amountOf(id)),
      amountSize: STORAGE_UI.amountSize,
      selected: () => this.actions.isPinned(id),
      click: () => this.onSlotClick(id),
      tooltip: () => {
        const hint = this.actions.isPinned(id) ? t("ui", "storage.clickToUnpin") : t("ui", "storage.clickToPin");
        return `${RESOURCES[id].name}\n${formatAmount(id, this.actions.amountOf(id))}\n${hint}`;
      },
    });
  }

  private onSlotClick(id: ResourcesID) {
    const wasPinned = this.actions.isPinned(id);
    const nowPinned = this.actions.togglePin(id);
    if (!wasPinned && !nowPinned) {
      toast(t("ui", "storage.barFull", { max: this.actions.maxPins }), "info");
    }
  }

  private computePresenceMask() {
    let mask = 0;
    for (let index = 0; index < RESOURCE_IDS.length; index++) {
      if (this.actions.amountOf(RESOURCE_IDS[index]) > 0) mask |= 1 << index;
    }
    return mask;
  }
}
