import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto, px } from "@navi/units";
import { assert } from "@axiom/utils";
import type Dwarf from "../../actors/dwarf";
import Drinker from "../../components/dwarfs/drinker";
import Effects from "../../components/dwarfs/effects";
import Equipment from "../../components/dwarfs/equipment";
import LayeredSprite from "../../components/common/layeredSprite";
import Morale from "../../components/dwarfs/morale";
import Outfit from "../../components/dwarfs/outfit";
import Seniority, { SENIORITY } from "../../components/dwarfs/seniority";
import Shift from "../../components/dwarfs/shift";
import Traits from "../../components/dwarfs/traits";
import { SPECIAL_BEERS } from "../../content/beers";
import { BASE_GEAR, BaseGearID, GEAR_SLOT_NAMES, ITEMS } from "../../content/gear";
import { FOREMAN_TRAIT, MAIN_TRAITS, TRAITS, TraitsID, WORKER_TRAITS, type TraitData } from "../../content/traits";
import { t } from "../../content/locales";
import { UI_THEME } from "../../content/ui";
import { CALENDAR } from "../../systems/core/calendar";
import type GameUI from "../../systems/ui/gameUI";
import type { PanelDef } from "../../systems/ui/gameUI";
import type Roster from "../../systems/dwarfs/roster";
import type { DwarfState } from "../../systems/dwarfs/roster";
import type Workforce from "../../systems/dwarfs/workforce";
import { bar } from "../elements/bar";
import { button } from "../elements/button";
import { column } from "../elements/column";
import { confirm } from "../elements/confirm";
import { dropdown, type DropdownItem } from "../elements/dropdown";
import { portrait } from "../elements/portrait";
import { row } from "../elements/row";
import { table, tableWindowWidth, type TableColumn, type UITable } from "../elements/table";
import { tabs, type TabItem } from "../elements/tabs";
import { text } from "../elements/text";
import { toast } from "../elements/toast";
import { tooltip } from "../elements/tooltip";
import type { UIWindow } from "../elements/window";

function crewColumns(): TableColumn[] {
  return [
    { title: "", width: 32 },
    { title: t("ui", "crew.columns.name"), width: 130 },
    { title: t("ui", "crew.columns.class"), width: 96 },
    { title: t("ui", "crew.columns.state"), width: 148 },
    { title: t("ui", "crew.columns.shift"), width: 52, align: "end" },
    { title: t("ui", "crew.columns.hours"), width: 52, align: "end" },
    { title: t("ui", "crew.columns.dmg"), width: 52, align: "end" },
    { title: t("ui", "crew.columns.spd"), width: 48, align: "end" },
    { title: t("ui", "crew.columns.wage"), width: 54, align: "end" },
    { title: t("ui", "crew.columns.morale"), width: 84, align: "center" },
    { title: t("ui", "crew.columns.traits"), width: 134 },
    { title: t("ui", "crew.columns.gearBeer"), width: 116 },
    { title: "", width: 112, align: "end" },
  ];
}

function assignColumns(): TableColumn[] {
  return [
    { title: t("ui", "crew.columns.class"), width: 160 },
    { title: t("ui", "crew.columns.gear"), width: 240 },
    { title: t("ui", "crew.columns.effects"), width: 420 },
  ];
}

const CREW_UI = {
  height: 660,
  controlsHeight: 40,
  listHeight: 420,
  portraitSize: 32,
  moraleWidth: 84,
  chipPadding: { top: 2, right: 5, bottom: 2, left: 5 },
  chipTextSize: 11,
  assignDropdownWidth: 220,
};

// Object.keys gives enum numbers as strings
const BASE_GEAR_IDS = Object.keys(BASE_GEAR).map(Number) as BaseGearID[];

type CrewTab = "all" | "working" | "tavern" | "tired" | "assign";
type SortKey = "name" | "damage" | "speed" | "wage" | "morale" | "hours" | "state";

function crewTabs(): TabItem<CrewTab>[] {
  return [
    { id: "all", title: t("ui", "crew.tabs.all") },
    { id: "working", title: t("ui", "crew.tabs.working") },
    { id: "tavern", title: t("ui", "crew.tabs.tavern") },
    { id: "tired", title: t("ui", "crew.tabs.tired") },
    { id: "assign", title: t("ui", "crew.tabs.assign") },
  ];
}

function sortItems(): { id: SortKey; title: string }[] {
  return [
    { id: "name", title: t("ui", "crew.sort.name") },
    { id: "damage", title: t("ui", "crew.sort.damage") },
    { id: "speed", title: t("ui", "crew.sort.speed") },
    { id: "wage", title: t("ui", "crew.sort.wage") },
    { id: "morale", title: t("ui", "crew.sort.morale") },
    { id: "hours", title: t("ui", "crew.sort.hours") },
    { id: "state", title: t("ui", "crew.sort.state") },
  ];
}

const STATE_ORDER: Record<DwarfState, number> = {
  working: 0,
  waiting: 1,
  travelling: 2,
  returning: 3,
  tavern: 4,
};

function roundOne(value: number) {
  return `${Math.round(value * 10) / 10}`;
}

function formatHour(hour: number | undefined) {
  if (hour === undefined) return "—";
  return `${String(Math.floor(hour) % CALENDAR.hoursPerDay).padStart(2, "0")}:00`;
}

function shortCode(name: string) {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function describeTrait(data: TraitData, hours?: number) {
  const heading = hours === undefined ? data.name : t("ui", "crew.hoursLeft", { name: data.name, hours: hours });
  const parts = [heading, data.description];
  for (const effect of data.effects) parts.push(`• ${effect.describe()}`);
  return parts.join("\n");
}

function traitsOf(dwarf: Dwarf) {
  const traits = dwarf.getComponent(Traits);
  assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
  return traits;
}

function effectsOf(dwarf: Dwarf) {
  const effects = dwarf.getComponent(Effects);
  assert(effects !== undefined, `Dwarf ${dwarf.name} has no Effects`);
  return effects;
}

function moraleOf(dwarf: Dwarf) {
  const morale = dwarf.getComponent(Morale);
  assert(morale !== undefined, `Dwarf ${dwarf.name} has no Morale`);
  return morale;
}

function drinkerOf(dwarf: Dwarf) {
  const drinker = dwarf.getComponent(Drinker);
  assert(drinker !== undefined, `Dwarf ${dwarf.name} has no Drinker`);
  return drinker;
}

function shiftOf(dwarf: Dwarf) {
  const shift = dwarf.getComponent(Shift);
  assert(shift !== undefined, `Dwarf ${dwarf.name} has no Shift`);
  return shift;
}

function seniorityOf(dwarf: Dwarf) {
  const seniority = dwarf.getComponent(Seniority);
  assert(seniority !== undefined, `Dwarf ${dwarf.name} has no Seniority`);
  return seniority;
}

function stateText(roster: Roster, dwarf: Dwarf) {
  const state = roster.stateOf(dwarf);
  const station = roster.stationOf(dwarf);
  const label = t("ui", `crew.states.${state}`);
  return station ? `${label} · ${station.name}` : label;
}

function gearSummary(dwarf: Dwarf) {
  const traits = traitsOf(dwarf);
  const drinker = drinkerOf(dwarf);
  const beer = drinker.specialBeer === undefined ? "" : ` + ${SPECIAL_BEERS[drinker.specialBeer].name}`;
  if (traits.foreman) {
    const equipment = dwarf.getComponent(Equipment);
    assert(equipment !== undefined, `Foreman ${dwarf.name} has no Equipment`);
    return `${t("ui", "crew.itemsCount", { count: equipment.list.size })}${beer}`;
  }
  const outfit = dwarf.getComponent(Outfit);
  assert(outfit !== undefined, `Worker ${dwarf.name} has no Outfit`);
  const worn = outfit.worn;
  if (!worn) return `${t("common", "labels.none")}${beer}`;
  return `${BASE_GEAR[worn.gear].name} L${worn.level}${beer}`;
}

function gearTooltip(dwarf: Dwarf) {
  const traits = traitsOf(dwarf);
  const lines: string[] = [];
  if (traits.foreman) {
    const equipment = dwarf.getComponent(Equipment);
    assert(equipment !== undefined, `Foreman ${dwarf.name} has no Equipment`);
    if (equipment.list.size === 0) lines.push(t("ui", "crew.noItemsEquipped"));
    for (const [slot, itemId] of equipment.list) {
      const item = ITEMS[itemId];
      lines.push(`${GEAR_SLOT_NAMES[slot]}: ${item.name}`);
      for (const effect of item.effects) lines.push(`  • ${effect.describe()}`);
    }
  } else {
    const outfit = dwarf.getComponent(Outfit);
    assert(outfit !== undefined, `Worker ${dwarf.name} has no Outfit`);
    const worn = outfit.worn;
    if (!worn) lines.push(t("ui", "crew.noStandardGear"));
    else {
      const data = BASE_GEAR[worn.gear];
      lines.push(t("ui", "dwarfCard.gearLevel", { name: data.name, level: worn.level }));
      for (const effect of data.levels[worn.level - 1]) lines.push(`  • ${effect.describe()}`);
    }
  }
  const beer = drinkerOf(dwarf).specialBeer;
  if (beer !== undefined) {
    const data = SPECIAL_BEERS[beer];
    lines.push(t("ui", "dwarfCard.beerLine", { name: data.name }));
    for (const effect of data.effects) lines.push(`  • ${effect.describe()}`);
  }
  return lines.join("\n");
}

function traitChip(parent: UINode, label: string, color: RGBA, tip: () => string) {
  const chip = Navi.append(
    new UINode({
      size: { width: auto(), height: auto() },
      style: {
        backgroundColor: color,
        padding: CREW_UI.chipPadding,
        layout: "stack",
        alignMain: "center",
        alignCross: "center",
      },
    }),
    parent,
  );
  text(chip, label, { size: CREW_UI.chipTextSize, color: UI_THEME.paper.inkCream });
  tooltip(chip, tip);
}

function buildTraitChips(cell: UINode, dwarf: Dwarf, workforce: Workforce) {
  const traits = traitsOf(dwarf);
  const holder = row(cell, { fit: true });
  let count = 0;
  if (traits.foreman) {
    traitChip(holder, "FM", UI_THEME.colors.selected, () => describeTrait(FOREMAN_TRAIT));
    count++;
  }
  for (const id of traits.list) {
    const data = TRAITS[id];
    const color = id === TraitsID.tired ? UI_THEME.colors.lacking : UI_THEME.colors.rowHover;
    traitChip(holder, shortCode(data.name), color, () => describeTrait(data, traits.hoursOf(id)));
    count++;
  }
  if (!traits.foreman) {
    for (const id of workforce.researched) {
      const data = WORKER_TRAITS[id];
      traitChip(holder, shortCode(data.name), UI_THEME.colors.barFill, () => describeTrait(data));
      count++;
    }
  }
  if (count === 0) text(holder, "—", { color: UI_THEME.colors.muted });
}

export function crewPanel(roster: Roster, workforce: Workforce, gameUI: GameUI): PanelDef {
  let tab: CrewTab = "all";
  let sortBy: SortKey = "name";
  let descending = false;
  let panelWindow: UIWindow | undefined;
  let sortRow: UINode | undefined;
  let rosterView: UINode | undefined;
  let assignView: UINode | undefined;
  let list: UITable | undefined;
  let empty: UINode | undefined;
  let lastKey = "";
  let lastAssignVersion = -1;

  function filtered() {
    const all = roster.dwarfs;
    if (tab === "working") return all.filter((dwarf) => roster.stateOf(dwarf) !== "tavern");
    if (tab === "tavern") return all.filter((dwarf) => roster.stateOf(dwarf) === "tavern");
    if (tab === "tired") return all.filter((dwarf) => traitsOf(dwarf).has(TraitsID.tired));
    return [...all];
  }

  function sorted(dwarfs: Dwarf[]) {
    const direction = descending ? -1 : 1;
    return dwarfs.sort((first, second) => {
      if (sortBy === "name") return first.name.localeCompare(second.name) * direction;
      if (sortBy === "damage") return (effectsOf(first).power - effectsOf(second).power) * direction;
      if (sortBy === "speed") return (effectsOf(first).speed - effectsOf(second).speed) * direction;
      if (sortBy === "wage") return (effectsOf(first).wage - effectsOf(second).wage) * direction;
      if (sortBy === "morale") return (moraleOf(first).value - moraleOf(second).value) * direction;
      if (sortBy === "hours") return (seniorityOf(first).workedHours - seniorityOf(second).workedHours) * direction;
      return (STATE_ORDER[roster.stateOf(first)] - STATE_ORDER[roster.stateOf(second)]) * direction;
    });
  }

  function listSignature() {
    const items = sorted(filtered());
    const traitsKey = items
      .map((dwarf) => `${dwarf.ID.description}:${roster.stateOf(dwarf)}:${[...traitsOf(dwarf).list].join(".")}`)
      .join(",");
    return `${tab}|${sortBy}|${descending}|${roster.moraleOn}|${workforce.version}|${traitsKey}`;
  }

  function confirmFire(dwarf: Dwarf) {
    confirm(
      panelWindow,
      t("ui", "crew.fireConfirm", { name: dwarf.name }),
      () => {
        if (!roster.dwarfs.includes(dwarf) || roster.stateOf(dwarf) !== "tavern") return;
        roster.dismiss(dwarf);
        toast(t("ui", "crew.fireToast", { name: dwarf.name }), "info");
        rebuildRows();
      },
      { title: t("ui", "crew.fireTitle"), yes: t("ui", "crew.fireButton"), no: t("common", "buttons.cancel") },
    );
  }

  function rebuildRows() {
    if (!list) return;
    lastKey = listSignature();
    Navi.clear(list.body);
    const items = sorted(filtered());
    empty?.setActive(items.length === 0);
    for (const dwarf of items) addDwarfRow(list, dwarf);
  }

  function addDwarfRow(target: UITable, dwarf: Dwarf) {
    const sprite = dwarf.getComponent(LayeredSprite);
    assert(sprite !== undefined, `Dwarf ${dwarf.name} has no LayeredSprite`);
    const traits = traitsOf(dwarf);
    const effects = effectsOf(dwarf);
    const main = MAIN_TRAITS[traits.main];
    const kindLabel = traits.foreman ? `${main.name} (F)` : main.name;
    target.row([
      { build: (cell) => portrait(cell, sprite.layers, CREW_UI.portraitSize) },
      dwarf.name,
      {
        build: (cell) => {
          const label = text(cell, kindLabel);
          tooltip(label, () => describeTrait(main));
        },
      },
      () => stateText(roster, dwarf),
      () => formatHour(shiftOf(dwarf).endsAt),
      {
        build: (cell) => {
          const seniority = seniorityOf(dwarf);
          const label = text(cell, () => `${Math.floor(seniority.workedHours)} h`);
          tooltip(label, () => t("ui", "crew.seniorityTip", { level: seniority.level, max: SENIORITY.maxLevel }));
        },
      },
      () => roundOne(effects.power),
      () => roundOne(effects.speed),
      () => `${roundOne(effects.wage)} L`,
      {
        build: (cell) => {
          if (!roster.moraleOn) {
            text(cell, "—", { color: UI_THEME.colors.muted });
            return;
          }
          const morale = moraleOf(dwarf);
          const meter = bar(cell, {
            width: CREW_UI.moraleWidth,
            value: () => {
              const max = Math.max(morale.range.max, 1);
              return morale.value / max;
            },
            label: () => `${Math.round(morale.value)}`,
          });
          tooltip(meter, () => {
            const range = morale.range;
            return t("ui", "crew.moraleTip", {
              value: Math.round(morale.value),
              max: Math.round(range.max),
              min: Math.round(range.min),
            });
          });
        },
      },
      { build: (cell) => buildTraitChips(cell, dwarf, workforce) },
      {
        build: (cell) => {
          const label = text(cell, () => gearSummary(dwarf), { color: UI_THEME.colors.muted });
          tooltip(label, () => gearTooltip(dwarf));
        },
      },
      {
        build: (cell) => {
          const actions = row(cell, { fit: true });
          button(actions, t("ui", "crew.cardButton"), () => {
            gameUI.close("crew");
            roster.showCard(dwarf, () => gameUI.open("crew"));
          });
          const inTavern = roster.stateOf(dwarf) === "tavern";
          const fireButton = button(actions, t("ui", "crew.fireButton"), () => confirmFire(dwarf), {
            disabled: !inTavern,
            sprite: "red",
          });
          if (!inTavern) tooltip(fireButton, t("ui", "crew.fireWaitTip"));
        },
      },
    ]);
  }

  function summaryText() {
    const counts = roster.counts();
    const total = roster.dwarfs.length;
    const active = total - counts.tavern;
    let wages = 0;
    let totalDamage = 0;
    for (const dwarf of roster.dwarfs) {
      const effects = effectsOf(dwarf);
      totalDamage += effects.power;
      wages += effects.wage;
    }
    const averageDamage = total > 0 ? roundOne(totalDamage / total) : "0";
    return t("ui", "crew.summary", {
      total: total,
      active: active,
      tavern: counts.tavern,
      wages: roundOne(wages),
      avgDamage: averageDamage,
    });
  }

  function gearEffectsText(gear: BaseGearID | undefined) {
    if (gear === undefined) return t("common", "labels.none");
    const level = workforce.level(gear);
    const effects = BASE_GEAR[gear].levels[level - 1] ?? [];
    if (effects.length === 0) return t("ui", "crew.noBonuses");
    return effects.map((effect) => effect.describe()).join(", ");
  }

  function rebuildAssign() {
    if (!assignView) return;
    lastAssignVersion = workforce.version;
    Navi.clear(assignView);
    text(assignView, t("ui", "crew.assignHint"), {
      color: UI_THEME.colors.muted,
    });
    const gearItems: DropdownItem<BaseGearID>[] = BASE_GEAR_IDS.map((gear) => {
      const level = workforce.level(gear);
      const locked = !workforce.isUnlocked(gear);
      return {
        id: gear,
        title: locked ? `${BASE_GEAR[gear].name} (${t("common", "labels.locked")})` : `${BASE_GEAR[gear].name} Lv.${level}`,
        locked: locked,
      };
    });
    const assignTable = table(assignView, assignColumns());
    for (const main of roster.recruitable()) {
      const mainData = MAIN_TRAITS[main];
      const assigned = workforce.assignments.get(main) ?? BaseGearID.universal;
      assignTable.row([
        {
          build: (cell) => {
            const label = text(cell, mainData.name);
            tooltip(label, () => describeTrait(mainData));
          },
        },
        {
          build: (cell) => {
            dropdown(
              cell,
              gearItems,
              assigned,
              (picked) => {
                workforce.assign(main, picked);
                workforce.touch();
                rebuildAssign();
              },
              { width: CREW_UI.assignDropdownWidth },
            );
          },
        },
        () => gearEffectsText(workforce.assignments.get(main)),
      ]);
    }
  }

  function showTab() {
    const isAssign = tab === "assign";
    sortRow?.setActive(!isAssign);
    rosterView?.setActive(!isAssign);
    assignView?.setActive(isAssign);
    if (isAssign) rebuildAssign();
    else rebuildRows();
  }

  return {
    id: "crew",
    get title() {
      return t("ui", "crew.title");
    },
    get label() {
      return t("ui", "crew.title");
    },
    bar: "top",
    width: tableWindowWidth(crewColumns()),
    height: CREW_UI.height,
    badge: () => roster.tiredCount,
    onClose() {
      panelWindow = undefined;
      sortRow = undefined;
      rosterView = undefined;
      assignView = undefined;
      list = undefined;
      empty = undefined;
      lastKey = "";
      lastAssignVersion = -1;
    },
    build(content, window) {
      panelWindow = window;
      tabs(content, crewTabs(), () => tab, (picked) => {
        tab = picked;
        showTab();
      });
      const controls = row(content, { align: "between" });
      controls.minSize = { width: auto(), height: px(CREW_UI.controlsHeight) };
      text(controls, summaryText, { color: UI_THEME.colors.muted });
      sortRow = row(controls, { fit: true });
      dropdown(sortRow, sortItems(), sortBy, (picked) => {
        sortBy = picked;
        rebuildRows();
      });
      button(sortRow, () => (descending ? t("ui", "crew.sort.desc") : t("ui", "crew.sort.asc")), () => {
        descending = !descending;
        rebuildRows();
      });
      rosterView = column(content);
      list = table(rosterView, crewColumns(), { height: CREW_UI.listHeight });
      empty = text(rosterView, t("ui", "crew.empty"), { color: UI_THEME.colors.muted });
      assignView = column(content);
      showTab();
    },
    update() {
      if (tab === "assign") {
        if (assignView && workforce.version !== lastAssignVersion) rebuildAssign();
        return;
      }
      if (list && listSignature() !== lastKey) rebuildRows();
    },
  };
}
