import Navi from "@navi/navi";
import UINode from "@navi/node";
import { Tweens } from "@navi/tween";
import { auto, pw, px } from "@navi/units";
import { COLOR } from "@axiom/color";
import { t } from "../../content/locales";
import { UI_SHEET, UI_THEME } from "../../content/ui";
import {
  BUILD_CATEGORIES,
  BUILD_ELEMENTS,
  BuildCategoryID,
  BuildElementID,
  categoriesOf,
  elementsOf,
  type BuildLayer,
} from "../../content/build";
import type BuildMode from "../../systems/mine/buildMode";
import type { ResourceCost, ResourcesID } from "../../content/resources";
import { button, buttonProps, runClicked, UIButton } from "../elements/button";
import { cost, costEntries } from "../elements/cost";
import { panelStyle } from "../elements/panel";
import { row } from "../elements/row";
import { text } from "../elements/text";
import { tooltip } from "../elements/tooltip";

const BUILD_MENU = {
  bottomMargin: 10,
  width: 720,
  panelPadding: { top: 10, right: 14, bottom: 10, left: 14 },
  panelGap: 7,
  cardWidth: 132,
  cardHeight: 54,
  cardPadding: { top: 8, right: 12, bottom: 8, left: 12 },
  cardGap: 6,
  cardTitleSize: 16,
  cardSubSize: 12,
  selectedOutline: 2,
  dividerHeight: 4,
  separatorWidth: 2,
  separatorHeight: 18,
  hamburgerSize: 26,
  hamburgerBarWidth: 12,
  hamburgerBarGap: 3,
};

const LAYERS: readonly BuildLayer[] = ["main", "deco"];

export default class BuildMenu {
  private readonly expandButton: UIButton;
  private readonly panel: UINode;
  private readonly layers: UINode;
  private readonly categories: UINode;
  private readonly elements: UINode;
  private isOpen = true;
  // Navi applies appends at the frame's end, so a second clear in the same frame misses the first
  // build: asked for any number of times, built once in update
  private elementsDirty = false;

  constructor(
    private readonly buildMode: BuildMode,
    private readonly missing: (cost: ResourceCost) => [ResourcesID, number][],
  ) {
    this.expandButton = this.createExpandButton();
    Navi.append(this.expandButton);
    this.expandButton.setActive(false);

    this.panel = Navi.append(this.createPanel());
    this.panel.setActive(false);

    const header = row(this.panel, { align: "between", gap: 10 });
    const nav = row(header, { fit: true, gap: 6 });
    this.layers = row(nav, { fit: true, gap: 4 });
    this.addSeparator(nav);
    this.categories = row(nav, { fit: true, gap: 4 });

    const tools = row(header, { fit: true, gap: 4 });
    const removeButton = button(tools, () => t("common", "buttons.remove"), () => this.buildMode.toggleRemoving(), {
      selected: () => this.buildMode.removing,
      sprite: "dark",
      compact: true,
      tag: "build:remove",
    });
    tooltip(removeButton, () => t("ui", "buildMenu.removeTip"));
    const collapseButton = this.createHamburgerButton(() => t("ui", "buildMenu.hideTip"));
    Navi.append(collapseButton, tools);

    this.addRule(this.panel, UI_SHEET.dividerRedThin, BUILD_MENU.dividerHeight);

    this.elements = Navi.append(
      new UINode({
        size: { width: pw(100), height: px(BUILD_MENU.cardHeight) },
        style: {
          backgroundColor: UI_THEME.colors.transparent,
          layout: "stack",
          direction: "row",
          alignCross: "center",
          gap: BUILD_MENU.cardGap,
        },
      }),
      this.panel,
    );

    this.showLayers();
    this.showCategories();
    this.buildElements();
  }

  public showSelected() {
    this.elementsDirty = true;
  }

  public showElements() {
    this.elementsDirty = true;
  }

  public update() {
    if (this.elementsDirty) this.buildElements();
    runClicked(this.expandButton, this.panel);
  }

  public show() {
    this.isOpen = true;
    this.panel.stopAllTweens();
    // a finished slide-out keeps its last offset, behind the edge
    this.panel.motion.offset.y = 0;
    this.expandButton.setActive(false);
    this.panel.setActive(true);
    // the headquarters' level or unlocked plans may have changed since the last time
    this.showCategories();
    this.showElements();
  }

  public hide() {
    this.panel.stopAllTweens();
    this.expandButton.setActive(false);
    this.panel.setActive(false);
  }

  private toggle() {
    this.isOpen = !this.isOpen;
    const panel = this.panel;
    const box = panel.pixelBox;
    const hidden = { x: 0, y: box.h + BUILD_MENU.bottomMargin + 16 };
    const ms = UI_THEME.buildMenu.slideMs;
    panel.stopAllTweens();
    if (this.isOpen) {
      this.expandButton.setActive(false);
      panel.setActive(true);
      panel.play(Tweens.slideIn(hidden, ms));
    } else {
      panel.play(
        Tweens.slideOut(hidden, ms, undefined, () => {
          panel.setActive(false);
          this.expandButton.setActive(true);
        }),
      );
    }
  }

  private pickLayer(layer: BuildLayer) {
    this.buildMode.pickLayer(layer);
    this.showLayers();
    this.showCategories();
    this.showElements();
  }

  private showLayers() {
    Navi.clear(this.layers);
    for (const layer of LAYERS) {
      button(this.layers, () => t("ui", `buildMenu.layers.${layer}`), () => this.pickLayer(layer), {
        selected: this.buildMode.layer === layer,
        sprite: "dark",
        compact: true,
      });
    }
  }

  public showCategories() {
    Navi.clear(this.categories);
    for (const category of categoriesOf(this.buildMode.layer)) {
      const data = BUILD_CATEGORIES[category];
      const lacking = this.buildMode.missingForCategory(category);
      const locked = this.buildMode.isCategoryLocked(category);
      const node = button(
        this.categories,
        data.title,
        () => {
          this.buildMode.pickCategory(category);
          this.showElements();
        },
        {
          selected: () => !this.buildMode.removing && this.buildMode.category === category,
          disabled: locked,
          sprite: "dark",
          compact: true,
          tag: `build:category:${BuildCategoryID[category]}`,
        },
      );
      if (lacking.length > 0) tooltip(node, lacking.join(", "));
    }
  }

  private buildElements() {
    this.elementsDirty = false;
    Navi.clear(this.elements);
    const category = this.buildMode.category;
    if (category === undefined) {
      text(this.elements, t("ui", "buildMenu.nothingHere"), { color: UI_THEME.colors.muted, size: BUILD_MENU.cardSubSize });
      Navi.markLayoutDirty();
      return;
    }
    for (const element of elementsOf(category)) this.addElementCard(element);
    Navi.markLayoutDirty();
  }

  private addElementCard(element: BuildElementID) {
    const data = BUILD_ELEMENTS[element];
    const locked = this.buildMode.isLocked(element);
    const lacking = this.buildMode.missingFor(element);
    const selected = !this.buildMode.removing && this.buildMode.selected === element;
    const sheet = locked ? UI_SHEET.btnDisabled : UI_SHEET.btnPaper;

    const card = new UIButton(() => this.buildMode.pick(element), {
      size: { width: px(BUILD_MENU.cardWidth), height: px(BUILD_MENU.cardHeight) },
      input: locked ? "disabled" : "absorb",
      style: {
        backgroundColor: selected ? UI_THEME.paper.hoverTint : COLOR.WHITE,
        backgroundImage: UI_SHEET.image,
        backgroundImageCrop: sheet.crop,
        backgroundImageSlice: sheet.slice,
        outline: selected
          ? { width: BUILD_MENU.selectedOutline, color: UI_THEME.colors.selected }
          : undefined,
        padding: BUILD_MENU.cardPadding,
        transitionMs: UI_THEME.motion.hoverMs,
        layout: "stack",
        direction: "col",
        alignMain: "center",
        alignCross: "start",
        gap: 2,
      },
      states: {
        hovered: { backgroundColor: UI_THEME.paper.hoverTint },
        pressed: { backgroundColor: UI_THEME.paper.pressTint, transitionMs: 0 },
        disabled: { backgroundColor: COLOR.WHITE },
      },
    });
    card.tags.add(`build:element:${BuildElementID[element]}`);
    Navi.append(card, this.elements);

    let titleColor = UI_THEME.paper.ink;
    if (locked) titleColor = UI_THEME.paper.inkDisabled;
    else if (selected) titleColor = UI_THEME.paper.inkRed;

    text(card, data.title, {
      color: titleColor,
      size: BUILD_MENU.cardTitleSize,
      font: UI_THEME.font.display,
    });

    if (locked) {
      text(card, t("common", "labels.locked"), { color: UI_THEME.paper.inkDisabled, size: BUILD_MENU.cardSubSize });
      if (lacking.length > 0) tooltip(card, lacking.join(", "));
      return;
    }

    const price = this.buildMode.costOf(element);
    const entries = costEntries(price, this.missing(price));
    if (entries.length === 0) {
      text(card, t("common", "labels.free"), { color: UI_THEME.paper.inkMuted, size: BUILD_MENU.cardSubSize });
    } else {
      cost(card, entries, true);
    }
    if (data.tool.hint) tooltip(card, data.tool.hint);
  }

  private createExpandButton() {
    const node = this.createHamburgerButton(() => t("ui", "buildMenu.showTip"));
    node.position = { x: px(0), y: px(BUILD_MENU.bottomMargin) };
    node.style.anchorX = "center";
    node.style.anchorY = "end";
    return node;
  }

  private createHamburgerButton(tip: string | (() => string)) {
    const props = buttonProps({ sprite: "dark" });
    props.size = { width: px(BUILD_MENU.hamburgerSize), height: px(BUILD_MENU.hamburgerSize) };
    props.style = {
      ...props.style,
      direction: "col",
      alignMain: "center",
      alignCross: "center",
      gap: BUILD_MENU.hamburgerBarGap,
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
    };
    const node = new UIButton(() => this.toggle(), props);
    for (let bar = 0; bar < 3; bar++) {
      Navi.append(
        new UINode({
          size: { width: px(BUILD_MENU.hamburgerBarWidth), height: px(UI_THEME.buildMenu.bars.height) },
          input: "none",
          style: { backgroundColor: UI_THEME.paper.inkCream },
        }),
        node,
      );
    }
    tooltip(node, tip);
    return node;
  }

  private createPanel() {
    return new UINode({
      position: { x: px(0), y: px(BUILD_MENU.bottomMargin) },
      size: { width: px(BUILD_MENU.width), height: auto() },
      style: {
        anchorX: "center",
        anchorY: "end",
        ...panelStyle("window"),
        padding: BUILD_MENU.panelPadding,
        layout: "stack",
        direction: "col",
        alignCross: "stretch",
        gap: BUILD_MENU.panelGap,
      },
    });
  }

  private addSeparator(parent: UINode) {
    Navi.append(
      new UINode({
        size: { width: px(BUILD_MENU.separatorWidth), height: px(BUILD_MENU.separatorHeight) },
        input: "none",
        style: { backgroundColor: UI_THEME.paper.inkMuted },
      }),
      parent,
    );
  }

  private addRule(parent: UINode, rule: { crop: Crop; slice: { top: number; right: number; bottom: number; left: number } }, height: number) {
    Navi.append(
      new UINode({
        size: { width: pw(100), height: px(height) },
        input: "none",
        style: {
          backgroundColor: COLOR.WHITE,
          backgroundImage: UI_SHEET.image,
          backgroundImageCrop: rule.crop,
          backgroundImageSlice: rule.slice,
        },
      }),
      parent,
    );
  }
}
