import Navi from "@navi/navi";
import type UINode from "@navi/node";
import {
  AGH_CATEGORIES,
  AGH_CATEGORY_IDS,
  AGH_UPGRADES,
  AghCategoryID,
  upgradesIn,
  type AghUpgradeID,
  type AghUpgradeLevel,
} from "../../content/agh";
import type { ResourceCost, ResourcesID } from "../../content/resources";
import { UI_THEME } from "../../content/ui";
import { closeOnCameraMove, UIWindow } from "../elements/window";
import { button } from "../elements/button";
import { column } from "../elements/column";
import { confirm } from "../elements/confirm";
import { cost, costEntries } from "../elements/cost";
import { paragraph } from "../elements/paragraph";
import { tabs, type TabItem } from "../elements/tabs";
import { text } from "../elements/text";
import { tooltip } from "../elements/tooltip";

const AGH_UI = {
  width: 480,
  height: 360,
};

const TABS: TabItem<AghCategoryID>[] = AGH_CATEGORY_IDS.map((id) => ({
  id: id,
  title: AGH_CATEGORIES[id].title,
}));

export interface AghActions {
  connected: () => boolean;
  levelOf: (id: AghUpgradeID) => number;
  maxLevelOf: (id: AghUpgradeID) => number;
  nextLevel: (id: AghUpgradeID) => AghUpgradeLevel | undefined;
  missing: (id: AghUpgradeID) => string[];
  lacking: (cost: ResourceCost) => [ResourcesID, number][];
  upgrade: (id: AghUpgradeID) => boolean;
}

export default class AghUI {
  private readonly window = new UIWindow({
    kind: "docked",
    width: AGH_UI.width,
    height: AGH_UI.height,
    title: "AGH",
    closeOnMove: closeOnCameraMove(),
  });
  private tab: AghCategoryID = AghCategoryID.roster;
  declare private tabBar: UINode;
  declare private body: UINode;
  private shownLacking = "";

  constructor(private readonly actions: AghActions) {}

  public open() {
    if (this.window.isOpen) return;
    const content = this.window.open();
    this.tabBar = column(content);
    this.body = column(content);
    this.showTab();
  }

  public close() {
    this.window.close();
  }

  public refresh() {
    if (this.window.isOpen) this.showTab();
  }

  public update() {
    if (this.window.isOpen && this.lackingKey() !== this.shownLacking) this.showTab();
    this.window.update();
  }

  // the costs are built once with their lacking marks, so a change in the store builds the tab again
  private lackingKey() {
    const next = upgradesIn(this.tab).map((id) => this.actions.nextLevel(id));
    return JSON.stringify(next.map((level) => (level ? this.actions.lacking(level.cost) : [])));
  }

  private pick(tab: AghCategoryID) {
    this.tab = tab;
    this.showTab();
  }

  private showTab() {
    Navi.clear(this.tabBar);
    tabs(this.tabBar, TABS, this.tab, (tab) => this.pick(tab));
    Navi.clear(this.body);
    this.shownLacking = this.lackingKey();
    if (!this.actions.connected()) {
      text(this.body, "Not connected to the network — connect this building to the shaft with rails", {
        color: UI_THEME.colors.lacking,
      });
    }
    const list = upgradesIn(this.tab);
    if (list.length === 0) {
      text(this.body, "Nothing to research here yet", { color: UI_THEME.colors.muted });
      return;
    }
    for (const id of list) this.buildUpgrade(this.body, id);
  }

  private buildUpgrade(parent: UINode, id: AghUpgradeID) {
    const level = this.actions.levelOf(id);
    const max = this.actions.maxLevelOf(id);
    const next = this.actions.nextLevel(id);
    const lacking = this.actions.missing(id);
    const connected = this.actions.connected();
    const locked = lacking.length > 0;
    const short = next !== undefined && this.actions.lacking(next.cost).length > 0;
    const shown = next ?? AGH_UPGRADES[id].levels[max - 1];
    const item = column(parent);
    const action = button(
      item,
      `${shown.title} (${level}/${max})`,
      () => {
        if (next !== undefined && !locked && !short && connected) this.askUpgrade(id, next);
      },
      { disabled: next === undefined || locked || short || !connected, sprite: "red" },
    );
    if (next !== undefined) cost(item, costEntries(next.cost, this.actions.lacking(next.cost)), false);
    tooltip(action, locked ? lacking.join(", ") : shown.description);
    if (locked) {
      text(item, lacking.join(", "), { color: UI_THEME.colors.lacking });
    } else {
      text(item, shown.description, { color: UI_THEME.colors.muted });
    }
  }

  private askUpgrade(id: AghUpgradeID, level: AghUpgradeLevel) {
    confirm(
      this.window,
      `Research ${level.title}?`,
      () => {
        if (this.actions.upgrade(id)) this.showTab();
      },
      {
        title: "Confirm research",
        details: (content) => {
          paragraph(content, level.description);
          cost(content, costEntries(level.cost, this.actions.lacking(level.cost)), false);
        },
      },
    );
  }
}
