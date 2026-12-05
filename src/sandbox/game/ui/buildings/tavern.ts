import Navi from "@navi/navi";
import type UINode from "@navi/node";
import { assert } from "@axiom/utils";
import type Dwarf from "../../actors/dwarf";
import LayeredSprite from "../../components/common/layeredSprite";
import Traits from "../../components/dwarfs/traits";
import { MAIN_TRAITS } from "../../content/traits";
import { t } from "../../content/locales";
import type { ResourceCost, ResourcesID } from "../../content/resources";
import { BUILDINGS, BuildingsID } from "../../content/structures";
import { UI_THEME } from "../../content/ui";
import { CALENDAR } from "../../systems/core/calendar";
import { closeOnCameraMove, UIWindow } from "../elements/window";
import { row } from "../elements/row";
import { text } from "../elements/text";
import { button } from "../elements/button";
import { header } from "../elements/header";
import { cost, costEntries } from "../elements/cost";
import { table, type UITable } from "../elements/table";
import { portrait } from "../elements/portrait";

export interface TavernActions {
  applications: () => readonly Dwarf[];
  limit: number;
  perDay: number;
  arrivalHour: number;
  hireCost: (dwarf: Dwarf) => ResourceCost;
  lacking: (cost: ResourceCost) => [ResourcesID, number][];
  dailyWage: (dwarf: Dwarf) => number;
  expiresIn: (dwarf: Dwarf) => number | undefined;
  hire: (dwarf: Dwarf) => void;
  dismiss: (dwarf: Dwarf) => void;
}

const TAVERN_UI = {
  width: 640,
  height: 540,
  listHeight: 360,
  applications: { look: 32, name: 120, type: 60, wage: 44, expires: 50, offer: 216 },
};

export default class TavernUI {
  private readonly window = new UIWindow({
    kind: "docked",
    width: TAVERN_UI.width,
    height: TAVERN_UI.height,
    title: () => BUILDINGS[BuildingsID.tavern].name,
    paper: true,
    closeOnMove: closeOnCameraMove(),
  });
  private list: UITable | undefined;
  private shown: readonly Dwarf[] = [];

  constructor(private readonly actions: TavernActions) {}

  public open() {
    if (this.window.isOpen) return;
    const content = this.window.open();
    this.buildApplications(content);
  }

  public close() {
    this.window.close();
  }

  public get isOpen() {
    return this.window.isOpen;
  }

  public update() {
    if (this.window.isOpen) this.followList();
    this.window.update();
  }

  public get uiWindow() {
    return this.window;
  }

  private followList() {
    const listed = this.actions.applications();
    const same =
      listed.length === this.shown.length && listed.every((dwarf, index) => dwarf === this.shown[index]);
    if (same) return;
    this.fillApplications();
  }

  private buildApplications(parent: UINode) {
    const actions = this.actions;
    const section = header(
      parent,
      () => t("buildings", "tavern.applicationsTitle", { count: actions.applications().length, limit: actions.limit }),
      true,
      false,
    );
    text(section, () => this.arrivalText(), { color: UI_THEME.paper.inkMuted });
    const columns = TAVERN_UI.applications;
    this.list = table(
      section,
      [
        { title: "", width: columns.look },
        { title: t("buildings", "tavern.columns.name"), width: columns.name },
        { title: t("buildings", "tavern.columns.class"), width: columns.type },
        { title: t("buildings", "tavern.columns.wage"), width: columns.wage, align: "end" },
        { title: t("buildings", "tavern.columns.leaves"), width: columns.expires, align: "end" },
        { title: "", width: columns.offer, align: "end" },
      ],
      { height: TAVERN_UI.listHeight, paper: true },
    );
    this.fillApplications();
  }

  private arrivalText() {
    const actions = this.actions;
    if (actions.applications().length >= actions.limit) return t("buildings", "tavern.listFull");
    return t("buildings", "tavern.arrivalsDaily", { count: actions.perDay, hour: hourText(actions.arrivalHour) });
  }

  private fillApplications() {
    const list = this.startList();
    const applications = this.actions.applications();
    if (applications.length === 0) {
      list.row(["", t("buildings", "tavern.nobodyWaits")]);
      return;
    }
    for (const dwarf of applications)
      list.row([
        { build: (cell) => portrait(cell, layersOf(dwarf)) },
        dwarf.name,
        MAIN_TRAITS[traitsOf(dwarf).main].name,
        `${roundOne(this.actions.dailyWage(dwarf))}`,
        () => {
          const hours = this.actions.expiresIn(dwarf);
          return hours === undefined ? "—" : `${Math.ceil(hours)} h`;
        },
        { build: (cell) => this.addOffer(cell, dwarf) },
      ]);
  }

  private addOffer(cell: UINode, dwarf: Dwarf) {
    const offer = row(cell, { fit: true });
    const price = this.actions.hireCost(dwarf);
    cost(offer, costEntries(price, this.actions.lacking(price)), true);
    button(offer, t("common", "buttons.hire"), () => this.actions.hire(dwarf), { tag: "tavern:hire", sprite: "red" });
    button(offer, t("common", "buttons.dismiss"), () => this.actions.dismiss(dwarf), { sprite: "dark" });
  }

  private startList() {
    const list = this.list;
    assert(list !== undefined, "The tavern's list is filled before it's built");
    this.shown = [...this.actions.applications()];
    Navi.clear(list.body);
    return list;
  }
}

function roundOne(value: number) {
  return Math.round(value * 10) / 10;
}

function hourText(hour: number) {
  return `${String(hour % CALENDAR.hoursPerDay).padStart(2, "0")}:00`;
}

function layersOf(dwarf: Dwarf) {
  const sprite = dwarf.getComponent(LayeredSprite);
  assert(sprite !== undefined, `Dwarf ${dwarf.name} has no LayeredSprite`);
  return sprite.layers;
}

function traitsOf(dwarf: Dwarf) {
  const traits = dwarf.getComponent(Traits);
  assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
  return traits;
}
