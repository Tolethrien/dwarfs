import type UINode from "@navi/node";
import { formatAmount, ResourcesID, type ResourceCost } from "../../content/resources";
import { t } from "../../content/locales";
import { BUILDINGS, BuildingsID } from "../../content/structures";
import type { HeadquartersLevel } from "../../components/buildings/headquarters";
import { CALENDAR } from "../../systems/core/calendar";
import { UI_THEME } from "../../content/ui";
import { closeOnCameraMove, UIWindow } from "../elements/window";
import { button } from "../elements/button";
import { confirm } from "../elements/confirm";
import { cost, costEntries } from "../elements/cost";
import { header } from "../elements/header";
import { input } from "../elements/input";
import { row } from "../elements/row";
import { stepper } from "../elements/stepper";
import { text } from "../elements/text";
import { toast } from "../elements/toast";

const HQ_UI = {
  width: 420,
  nameWidth: 160,
  nameMaxLength: 24,
};

export interface HeadquartersActions {
  director: () => string;
  setDirector: (name: string) => void;
  level: () => number;
  next: () => HeadquartersLevel | undefined;
  shaftLimit: (level: number) => number;
  hasBuilding: (id: BuildingsID) => boolean;
  missing: (cost: ResourceCost) => [ResourcesID, number][];
  upgrade: () => void;
  paydayHour: number;
  crew: () => number;
  dailyWages: () => number;
  beer: () => number;
  shipmentHour: number;
  shipmentStone: number;
  shipmentBeer: number;
  shipDaily: () => number;
  shipReserve: () => number;
  shippable: () => number;
  changeShipDaily: (step: number) => void;
  changeShipReserve: (step: number) => void;
}

export default class HeadquartersUI {
  private readonly window = new UIWindow({
    kind: "docked",
    width: HQ_UI.width,
    title: () => BUILDINGS[BuildingsID.headquarters].name,
    closeOnMove: closeOnCameraMove(),
  });

  constructor(private readonly actions: HeadquartersActions) {}

  public open() {
    if (this.window.isOpen) return;
    this.build(this.window.open());
  }

  public close() {
    this.window.close();
  }

  public update() {
    this.window.update();
  }

  private build(parent: UINode) {
    const level = this.actions.level();
    this.buildDirector(parent);
    text(parent, t("buildings", "headquarters.mineLevel", { level: level }));
    text(parent, t("buildings", "headquarters.shaftDepth", { depth: this.actions.shaftLimit(level) }), {
      color: UI_THEME.colors.muted,
    });
    this.buildUpgrade(parent, level);
    this.buildWages(parent);
    this.buildShipment(parent);
  }

  private buildDirector(parent: UINode) {
    const line = row(parent, { align: "between" });
    text(line, t("buildings", "headquarters.overforemanLabel"));
    const controls = row(line, { fit: true });
    const commit = (raw: string) => {
      const trimmed = raw.trim();
      if (trimmed.length === 0) {
        field.value = this.actions.director();
        return;
      }
      this.actions.setDirector(trimmed);
      field.value = this.actions.director();
      toast(t("buildings", "headquarters.overforemanRenamed", { name: field.value }), "success");
    };
    const field = input(controls, {
      value: this.actions.director(),
      placeholder: t("buildings", "shared.name"),
      width: HQ_UI.nameWidth,
      maxLength: HQ_UI.nameMaxLength,
      keepOnBlur: true,
      submit: commit,
    });
    button(controls, t("buildings", "shared.save"), () => commit(field.value));
  }

  private buildUpgrade(parent: UINode, level: number) {
    const next = this.actions.next();
    if (next?.cost === undefined) {
      text(parent, t("buildings", "headquarters.highestLevel"), { color: UI_THEME.colors.muted });
      return;
    }
    const section = header(parent, t("buildings", "headquarters.levelTitle", { level: level + 1 }));
    text(section, t("buildings", "headquarters.shaftDepth", { depth: this.actions.shaftLimit(level + 1) }));
    const requires = next.requires ?? [];
    let missingBuilding = false;
    for (const id of requires) {
      const built = this.actions.hasBuilding(id);
      if (!built) missingBuilding = true;
      const prefix = built ? t("common", "buttons.ok") : t("buildings", "shared.missing");
      text(section, `${prefix}: ${BUILDINGS[id].name}`, {
        color: built ? UI_THEME.colors.gain : UI_THEME.colors.lacking,
      });
    }
    cost(section, costEntries(next.cost, this.actions.missing(next.cost)));
    if (next.rewards) {
      const rewardRow = row(section, { fit: true });
      text(rewardRow, t("buildings", "shared.reward"), { color: UI_THEME.colors.muted });
      cost(rewardRow, costEntries(next.rewards, []));
    }
    button(
      section,
      t("common", "buttons.upgrade"),
      () =>
        confirm(this.window, t("buildings", "headquarters.upgradeConfirm", { level: level + 1 }), () =>
          this.actions.upgrade(),
        ),
      { sprite: "red", disabled: missingBuilding },
    );
  }

  private buildWages(parent: UINode) {
    const actions = this.actions;
    const section = header(parent, t("buildings", "headquarters.dailyWages"));
    text(section, t("buildings", "headquarters.wagesNote", { hour: hourText(actions.paydayHour) }), {
      color: UI_THEME.colors.muted,
    });
    const line = row(section, { align: "between" });
    text(line, () => t("buildings", "headquarters.nextPayday", { count: actions.crew() }));
    text(line, () =>
      t("buildings", "headquarters.beerAmount", { amount: formatAmount(ResourcesID.beer, actions.dailyWages()) }),
    );
    text(section, () => this.wagesShortText(), { color: UI_THEME.colors.lacking });
  }

  private wagesShortText() {
    const short = this.actions.dailyWages() - this.actions.beer();
    return short > 0 ? t("buildings", "headquarters.wagesShort", { amount: formatAmount(ResourcesID.beer, short) }) : "";
  }

  private buildShipment(parent: UINode) {
    const actions = this.actions;
    const section = header(parent, t("buildings", "headquarters.stoneShipment"));
    text(
      section,
      t("buildings", "headquarters.shipmentRate", {
        hour: hourText(actions.shipmentHour),
        stone: formatAmount(ResourcesID.stone, actions.shipmentStone),
        beer: formatAmount(ResourcesID.beer, actions.shipmentBeer),
      }),
      { color: UI_THEME.colors.muted },
    );
    stepper(
      section,
      t("buildings", "headquarters.sendDaily"),
      () => formatAmount(ResourcesID.stone, actions.shipDaily()),
      (step) => actions.changeShipDaily(step),
    );
    stepper(
      section,
      t("buildings", "headquarters.keepAtLeast"),
      () => formatAmount(ResourcesID.stone, actions.shipReserve()),
      (step) => actions.changeShipReserve(step),
    );
    text(
      section,
      () => {
        const stone = actions.shippable();
        const beer = (stone * actions.shipmentBeer) / actions.shipmentStone;
        return t("buildings", "headquarters.nextShipment", {
          stone: formatAmount(ResourcesID.stone, stone),
          beer: formatAmount(ResourcesID.beer, beer),
        });
      },
      { color: UI_THEME.colors.muted },
    );
  }
}

function hourText(hour: number) {
  return `${String(hour % CALENDAR.hoursPerDay).padStart(2, "0")}:00`;
}
