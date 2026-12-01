import Navi from "@navi/navi";
import type UINode from "@navi/node";
import AxiomMath from "@axiom/math";
import { assert } from "@axiom/utils";
import type Dwarf from "../../actors/dwarf";
import type Station from "../../actors/station";
import { STATION } from "../../actors/station";
import LayeredSprite from "../../components/common/layeredSprite";
import Shift from "../../components/dwarfs/shift";
import Traits from "../../components/dwarfs/traits";
import { MAIN_TRAITS, MainTraitsID } from "../../content/traits";
import { SPECIAL_BEERS, type SpecialBeerID } from "../../content/beers";
import type { LaunchItemID } from "../../content/items";
import { RESOURCES, type ResourceCost, type ResourcesID } from "../../content/resources";
import { UI_THEME } from "../../content/ui";
import { CALENDAR } from "../../systems/core/calendar";
import type { DwarfState } from "../../systems/dwarfs/roster";
import { closeOnCameraMove, UIWindow } from "../elements/window";
import { row } from "../elements/row";
import { text } from "../elements/text";
import { button, type UIButton } from "../elements/button";
import { header } from "../elements/header";
import { stepper } from "../elements/stepper";
import { gridCells } from "../elements/grid";
import { cost, costEntries } from "../elements/cost";
import { table, type UITable } from "../elements/table";
import { portrait } from "../elements/portrait";
import { dropdown, type DropdownItem } from "../elements/dropdown";
import { collapsible } from "../elements/collapsible";
import { input } from "../elements/input";

export interface StationMenuActions {
  classes: () => MainTraitsID[];
  freeCount: (main: MainTraitsID) => number;
  wage: (main: MainTraitsID, hours: number) => ResourceCost | undefined;
  lacking: (cost: ResourceCost) => [ResourcesID, number][];
  connected: (station: Station) => boolean;
  haul: (station: Station) => string;
  order: (main: MainTraitsID, hours: number, beer: SpecialBeerID | undefined, station: Station) => void;
  beerOf: (dwarf: Dwarf, station: Station) => SpecialBeerID | undefined;
  rename: (station: Station, name: string) => void;
  setPriority: (station: Station, priority: number) => void;
  assigned: (station: Station) => Dwarf[];
  stateOf: (dwarf: Dwarf) => DwarfState;
  canShoot: (station: Station) => boolean;
  shoot: (station: Station) => void;
  items: (station: Station) => LaunchItemID[];
  itemCount: (item: LaunchItemID) => number;
  shootItem: (station: Station, item: LaunchItemID) => void;
  recall: (station: Station, working: boolean) => void;
  inTavern: () => Dwarf[];
  hasBrewery: () => boolean;
  // temporary, for testing: says itself why not
  sendNow: (dwarf: Dwarf, hours: number, beer: SpecialBeerID | undefined, station: Station) => void;
}

const MENU = {
  width: 400,
  top: 180,
  ordered: { look: 32, name: 112, state: 156, listHeight: 135 },
  nameLength: 24,
};

const BEERS: DropdownItem<SpecialBeerID | undefined>[] = [
  { id: undefined, title: "No special beer" },
  ...(Object.keys(SPECIAL_BEERS).map(Number) as SpecialBeerID[]).map((id) => ({
    id: id as SpecialBeerID | undefined,
    title: SPECIAL_BEERS[id].name,
  })),
];

export default class StationMenuUI {
  private readonly window = new UIWindow({
    kind: "docked",
    slot: "center",
    width: MENU.width,
    top: MENU.top,
    title: () => this.station?.name ?? "",
    paper: true,
    closeOnMove: closeOnCameraMove(),
    onClose: () => {
      this.station = undefined;
      this.shownItems = [];
    },
  });
  private station: Station | undefined;
  private main = MainTraitsID.intern;
  private hours = STATION.shift.start;
  private beer: SpecialBeerID | undefined = undefined;
  private settingsOpen = false;
  declare private classes: UINode;
  declare private wage: UINode;
  declare private shootButton: UIButton;
  declare private orderButton: UIButton;
  declare private unconnected: UINode;
  declare private list: UITable;
  declare private itemsSection: UINode;
  declare private itemsGrid: UINode;
  private shownItems: LaunchItemID[] = [];
  private shownWage = "";
  private shownOrdered: Dwarf[] = [];
  // the debug pick: the dropdown reads this list on every opening, refilled in place
  private readonly tavernItems: DropdownItem<Dwarf | undefined>[] = [];
  private shownTavern: Dwarf[] = [];
  private picked: Dwarf | undefined;

  constructor(private readonly actions: StationMenuActions) {}

  public update() {
    const station = this.station;
    if (station) {
      this.shootButton.input = this.actions.canShoot(station) ? "absorb" : "disabled";
      this.showItems(station);
      const connected = this.actions.connected(station);
      this.orderButton.input = connected ? "absorb" : "disabled";
      this.unconnected.setActive(!connected);
      this.showWage(station);
      this.showOrdered(station);
      this.showTavern();
    }
    this.window.update();
  }

  public open(station: Station) {
    if (this.station === station && this.window.isOpen) return;
    this.window.close();
    this.station = station;
    if (this.actions.freeCount(this.main) === 0) {
      const available = this.actions.classes().find((main) => this.actions.freeCount(main) > 0);
      if (available !== undefined) this.main = available;
    }
    this.build(this.window.open(), station);
  }

  public close() {
    this.window.close();
  }

  public get isOpen() {
    return this.window.isOpen;
  }

  public get selectedHours() {
    return this.hours;
  }

  private build(content: UINode, station: Station) {
    const paper = UI_THEME.paper;
    text(content, () => `Haul: ${this.actions.haul(station)}`, { color: paper.inkRed });
    const order = header(content, "Order", true);
    this.unconnected = text(order, "No working route from the tavern, nobody can be sent here", {
      color: paper.inkRed,
    });
    this.unconnected.setActive(!this.actions.connected(station));
    this.classes = gridCells(order);
    this.showClasses();
    stepper(
      order,
      "Shift",
      () => `${this.shiftHours(station)} h`,
      (step) => {
        if (station.isLauncher) return;
        this.hours = AxiomMath.clamp(this.hours + step, STATION.shift.min, STATION.shift.max);
      },
      { plusTag: "station:shiftPlus", paper: true, disabled: station.isLauncher },
    );
    if (this.actions.hasBrewery()) {
      const beer = row(order, { align: "between" });
      text(beer, "Beer", { color: paper.ink });
      dropdown(beer, BEERS, this.beer, (id) => (this.beer = id), { paper: true });
    }
    const actions = row(order, { align: "between" });
    this.wage = row(actions, { fit: true });
    this.wage.tags.add("station:wage");
    this.shownWage = "";
    this.showWage(station);
    const buttons = row(actions, { fit: true });
    this.orderButton = button(
      buttons,
      "Order",
      () => this.actions.order(this.main, this.shiftHours(station), this.selectedBeer(), station),
      {
        tag: "station:order",
        sprite: "dark",
      },
    );
    this.shootButton = button(buttons, "Shoot", () => this.actions.shoot(station), {
      tag: "station:shoot",
      sprite: "dark",
    });
    this.addSendNow(order, station);

    this.itemsSection = header(content, "Items", true);
    this.itemsGrid = gridCells(this.itemsSection);
    this.shownItems = [];
    this.fillItems(station, this.actions.items(station));

    const limit = station.isLauncher ? STATION.launcherLimit : STATION.manualLimit;
    const ordered = header(
      content,
      () => `Ordered ${this.actions.assigned(station).length}/${limit}`,
      true,
    );
    const columns = MENU.ordered;
    this.list = table(
      ordered,
      [
        { title: "", width: columns.look },
        { title: "Name", width: columns.name },
        { title: "", width: columns.state },
      ],
      { height: columns.listHeight, paper: true },
    );
    this.shownOrdered = [];
    this.fillOrdered(station);
    const recall = row(content, { fit: true });
    button(recall, "Recall waiting", () => this.actions.recall(station, false), { sprite: "dark" });
    button(recall, "Recall all", () => this.actions.recall(station, true), { sprite: "dark" });
    this.addSettings(this.window.frame, station);
  }

  private addSendNow(parent: UINode, station: Station) {
    const line = row(parent, { align: "between" });
    text(line, "Debug", { color: UI_THEME.paper.ink });
    const pick = row(line, { fit: true });
    this.shownTavern = [];
    this.showTavern();
    dropdown(pick, this.tavernItems, this.picked, (dwarf) => (this.picked = dwarf), { paper: true });
    button(
      pick,
      "Send now",
      () => {
        if (this.picked) this.actions.sendNow(this.picked, this.shiftHours(station), this.selectedBeer(), station);
      },
      { sprite: "dark" },
    );
  }

  private showTavern() {
    const tavern = this.actions.inTavern();
    const same = tavern.length === this.shownTavern.length && tavern.every((dwarf, index) => dwarf === this.shownTavern[index]);
    if (same) return;
    this.shownTavern = tavern;
    this.tavernItems.length = 0;
    this.tavernItems.push({ id: undefined, title: "Pick a dwarf" });
    for (const dwarf of tavern) {
      const traits = dwarf.getComponent(Traits);
      assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
      const rank = traits.foreman ? ", foreman" : "";
      this.tavernItems.push({ id: dwarf, title: `${dwarf.name} (${MAIN_TRAITS[traits.main].name}${rank})` });
    }
  }

  private addSettings(parent: UINode, station: Station) {
    const settings = collapsible(parent, "Settings", this.settingsOpen, (open) => (this.settingsOpen = open), "footer");
    const name = row(settings, { align: "between" });
    text(name, "Name", { color: UI_THEME.paper.ink });
    input(name, {
      value: station.name,
      maxLength: MENU.nameLength,
      width: MENU.width / 2,
      paper: true,
      submit: (value) => {
        if (value.trim().length > 0) this.actions.rename(station, value.trim());
      },
    });
    stepper(
      settings,
      "Priority",
      () => `${station.priority}`,
      (step) => {
        this.actions.setPriority(station, Math.max(station.priority + step, 0));
      },
      { paper: true },
    );
  }

  private showItems(station: Station) {
    const items = this.actions.items(station);
    const same =
      items.length === this.shownItems.length &&
      items.every((item, index) => item === this.shownItems[index]);
    if (!same) this.fillItems(station, items);
  }

  private fillItems(station: Station, items: LaunchItemID[]) {
    this.shownItems = items;
    this.itemsSection.setActive(items.length > 0);
    Navi.clear(this.itemsGrid);
    for (const item of items) {
      button(
        this.itemsGrid,
        () => `${RESOURCES[item].name} (${this.actions.itemCount(item)})`,
        () => this.actions.shootItem(station, item),
        { sprite: "dark" },
      );
    }
    Navi.markLayoutDirty();
  }

  private showClasses() {
    Navi.clear(this.classes);
    for (const main of this.actions.classes())
      button(
        this.classes,
        () => `${MainTraitsID[main]} (${this.actions.freeCount(main)})`,
        () => {
          this.main = main;
          this.showClasses();
        },
        { selected: main === this.main, sprite: "paper" },
      );
  }

  private shiftHours(station: Station) {
    return station.isLauncher ? STATION.launcherShift : this.hours;
  }

  private selectedBeer() {
    return this.actions.hasBrewery() ? this.beer : undefined;
  }

  private showWage(station: Station) {
    const wage = this.actions.wage(this.main, this.shiftHours(station));
    const lacking = wage ? this.actions.lacking(wage) : [];
    const shown = JSON.stringify([wage, lacking]);
    if (shown === this.shownWage) return;
    this.shownWage = shown;
    Navi.clear(this.wage);
    if (wage) cost(this.wage, costEntries(wage, lacking), true);
    else text(this.wage, "Nobody free", { color: UI_THEME.paper.inkMuted });
  }

  private showOrdered(station: Station) {
    const ordered = this.actions.assigned(station);
    const same =
      ordered.length === this.shownOrdered.length &&
      ordered.every((dwarf, index) => dwarf === this.shownOrdered[index]);
    if (!same) this.fillOrdered(station);
  }

  private fillOrdered(station: Station) {
    const ordered = this.actions.assigned(station);
    this.shownOrdered = ordered;
    Navi.clear(this.list.body);
    if (ordered.length === 0) {
      this.list.row(["", "Nobody ordered"]);
      return;
    }
    for (const dwarf of ordered) {
      const sprite = dwarf.getComponent(LayeredSprite);
      assert(sprite !== undefined, `Dwarf ${dwarf.name} has no LayeredSprite`);
      this.list.row([
        { build: (cell) => portrait(cell, sprite.layers) },
        dwarf.name,
        () => this.stateText(dwarf, station),
      ]);
    }
  }

  private stateText(dwarf: Dwarf, station: Station) {
    const beer = this.actions.beerOf(dwarf, station);
    const state = this.whereText(dwarf);
    return beer === undefined ? state : `${state} · ${SPECIAL_BEERS[beer].name}`;
  }

  private whereText(dwarf: Dwarf) {
    const state = this.actions.stateOf(dwarf);
    if (state === "travelling") return "on the way";
    if (state !== "working") return state;
    const shift = dwarf.getComponent(Shift);
    assert(shift !== undefined, `Dwarf ${dwarf.name} has no Shift`);
    const hour = String((shift.endsAt ?? 0) % CALENDAR.hoursPerDay).padStart(2, "0");
    return `working till ${hour}:00`;
  }
}
