import Navi from "@navi/navi";
import UINode from "@navi/node";
import { pw } from "@navi/units";
import { QUEST_CATEGORIES, questCategoryOf, type QuestCategoryID } from "../../content/quests";
import { t } from "../../content/locales";
import { UI_THEME } from "../../content/ui";
import type { ObjectiveState } from "../../quests/objective";
import type Quests from "../../systems/core/quests";
import type { QuestEntry } from "../../systems/core/quests";
import type { PanelDef } from "../../systems/ui/gameUI";
import { button } from "../elements/button";
import { collapsible } from "../elements/collapsible";
import { column } from "../elements/column";
import { confirm } from "../elements/confirm";
import { cost, costEntries } from "../elements/cost";
import { divider } from "../elements/divider";
import { paragraph } from "../elements/paragraph";
import { row } from "../elements/row";
import { scrollList } from "../elements/scrollList";
import { tabs, type TabItem } from "../elements/tabs";
import { text } from "../elements/text";
import type { UIWindow } from "../elements/window";
import { formatObjectiveProgress, formatQuestTime, objectiveCheckbox } from "../hud/quests";

const QUESTS_PANEL = {
  width: 680,
  windowHeight: 520,
  height: 390,
  listWidth: 240,
  confirmWidth: 440,
  checkboxSize: 18,
  stripeWidth: 3,
};

type QuestsTab = "active" | "completed";

function formatDayHour(day: number | undefined, hour: number | undefined) {
  if (day === undefined || hour === undefined) return "";
  const padded = String(hour).padStart(2, "0");
  return `${t("common", "labels.day")} ${day} ${padded}:00`;
}

function hasRewards(entry: QuestEntry) {
  const rewards = entry.def.rewards;
  if (!rewards) return false;
  if (rewards.resources && Object.keys(rewards.resources).length > 0) return true;
  if (rewards.plans && rewards.plans.length > 0) return true;
  return Boolean(rewards.notes && rewards.notes.length > 0);
}

export function questsPanel(quests: Quests): PanelDef {
  let tab: QuestsTab = "active";
  let selectedId: string | undefined;
  let panelWindow: UIWindow | undefined;
  let tabBarHost: UINode | undefined;
  let bodyHost: UINode | undefined;
  let listHost: UINode | undefined;
  let detailList: UINode | undefined;
  let listScroll = 0;
  let shownVersion = -1;
  let shownTimeKey = "";
  const openCategories = new Map<QuestCategoryID, boolean>();

  function isCategoryOpen(id: QuestCategoryID) {
    return openCategories.get(id) ?? true;
  }

  function innerWidth() {
    const padding = UI_THEME.panel.window.padding;
    return QUESTS_PANEL.width - padding.left - padding.right;
  }

  function entriesForTab(currentTab: QuestsTab) {
    return currentTab === "active" ? quests.activeList : quests.archiveList;
  }

  function applyFocus() {
    const focused = quests.consumeFocus();
    if (!focused) return false;
    const entry = quests.get(focused);
    if (!entry) return false;
    tab = entry.status === "active" || entry.status === "ready" ? "active" : "completed";
    selectedId = focused;
    return true;
  }

  function ensureSelection() {
    const entries = entriesForTab(tab);
    if (selectedId && entries.some((entry) => entry.def.id === selectedId)) return;
    selectedId = entries[0]?.def.id;
  }

  function buildTimeKey() {
    let key = "";
    for (const entry of quests.activeList) {
      const left = quests.hoursLeft(entry);
      if (left !== undefined) key += `${entry.def.id}:${Math.ceil(left)}|`;
    }
    return key;
  }

  function renderTabs() {
    if (!tabBarHost) return;
    Navi.clear(tabBarHost);
    const ready = quests.readyCount;
    const items: TabItem<QuestsTab>[] = [
      { id: "active", title: ready > 0 ? t("ui", "quests.activeCount", { count: ready }) : t("ui", "quests.active") },
      { id: "completed", title: t("ui", "quests.completed") },
    ];
    tabs(tabBarHost, items, () => tab, (picked) => {
      if (tab === picked) return;
      tab = picked;
      selectedId = undefined;
      listScroll = 0;
      renderAll();
    });
  }

  function renderDetail() {
    if (!detailList) return;
    Navi.clear(detailList);
    const entry = selectedId ? quests.get(selectedId) : undefined;
    if (!entry) {
      text(detailList, t("ui", "quests.selectHint"), { color: UI_THEME.colors.muted });
      return;
    }

    const isLive = entry.status === "active" || entry.status === "ready";
    const category = questCategoryOf(entry.def.category);

    const head = row(detailList, { align: "between" });
    text(head, entry.def.title, { size: UI_THEME.text.title, color: UI_THEME.colors.title });
    if (isLive) {
      const pinned = quests.isPinned(entry.def.id);
      const label = pinned ? t("ui", "quests.unpin") : t("ui", "quests.pin");
      button(head, label, () => quests.togglePin(entry.def.id), {
        sprite: pinned ? "red" : "dark",
        compact: true,
        disabled: !pinned && !quests.canPin(entry.def.id),
        tag: "quests:pin",
      });
    }

    const meta = row(detailList, { align: "between" });
    text(meta, category.title, { color: UI_THEME.colors.muted });
    renderStatus(meta, entry);

    if (isLive) {
      const left = quests.hoursLeft(entry);
      if (left !== undefined) {
        text(detailList, t("ui", "quests.timeLeft", { time: formatQuestTime(left) }), { color: UI_THEME.colors.lacking });
      }
    }

    paragraph(detailList, entry.def.description);

    divider(detailList, t("common", "labels.objectives"));
    for (const objective of entry.objectives) renderObjective(detailList, objective, entry.status === "completed");

    if (hasRewards(entry)) {
      divider(detailList, t("ui", "quests.rewards"));
      const rewards = entry.def.rewards!;
      if (rewards.resources) cost(detailList, costEntries(rewards.resources, []));
      if (rewards.plans) {
        for (const plan of rewards.plans) {
          paragraph(detailList, t("ui", "quests.blueprint", { plan: plan }), { color: UI_THEME.colors.muted });
        }
      }
      if (rewards.notes) {
        for (const note of rewards.notes) {
          paragraph(detailList, `• ${note}`, { color: UI_THEME.colors.gain });
        }
      }
    }

    if (isLive) {
      const actions = row(detailList, { fit: true });
      const consumes = entry.objectives.some((objective) => objective.consumes);
      const claimLabel = consumes ? t("ui", "quests.turnInClaim") : t("ui", "quests.claimReward");
      const ready = entry.status === "ready";
      button(actions, claimLabel, () => tryClaim(entry), {
        sprite: ready ? "red" : "dark",
        disabled: !ready,
      });
    }
  }

  function tryClaim(entry: QuestEntry) {
    const prompt = entry.def.confirm;
    if (!prompt) {
      quests.claim(entry.def.id);
      return;
    }
    confirm(panelWindow, prompt.question, () => quests.claim(entry.def.id), {
      title: prompt.title,
      width: QUESTS_PANEL.confirmWidth,
      yes: prompt.yes ?? t("common", "buttons.confirm"),
      no: prompt.no ?? t("common", "buttons.cancel"),
      details: prompt.details
        ? (content) => {
            for (const line of prompt.details!) paragraph(content, `• ${line}`, { color: UI_THEME.colors.muted });
          }
        : undefined,
    });
  }

  function renderStatus(parent: UINode, entry: QuestEntry) {
    if (entry.status === "ready") {
      text(parent, t("ui", "quests.readyToClaim"), { color: UI_THEME.colors.gain });
      return;
    }
    if (entry.status === "active") {
      text(parent, t("ui", "quests.inProgress"), { color: UI_THEME.colors.muted });
      return;
    }
    const stamp = formatDayHour(entry.finishedDay, entry.finishedHour);
    if (entry.status === "completed") {
      const done = t("ui", "quests.completed");
      text(parent, stamp ? `${done} · ${stamp}` : done, { color: UI_THEME.colors.gain });
      return;
    }
    const failed = t("ui", "quests.failed");
    text(parent, stamp ? `${failed} · ${stamp}` : failed, { color: UI_THEME.colors.lacking });
  }

  function renderObjective(parent: UINode, objective: ObjectiveState, forceMet: boolean) {
    const met = forceMet || objective.isMet();
    const progress = objective.progress?.();
    const line = row(parent, { align: "between", gap: UI_THEME.spacing.gap });
    const left = row(line, { fit: true, gap: UI_THEME.spacing.gap });
    objectiveCheckbox(left, met, QUESTS_PANEL.checkboxSize);
    const suffix = objective.consumes && !forceMet ? t("ui", "quests.deliveredSuffix") : "";
    text(left, `${objective.label}${suffix}`, {
      color: met ? UI_THEME.colors.muted : UI_THEME.colors.text,
    });
    if (progress) {
      text(line, formatObjectiveProgress(progress), {
        color: met ? UI_THEME.colors.gain : UI_THEME.colors.muted,
      });
    }
  }

  function renderList() {
    if (!bodyHost) return;
    Navi.clear(bodyHost);
    const entries = entriesForTab(tab);
    ensureSelection();

    const layout = row(bodyHost, { align: "start", gap: UI_THEME.spacing.windowGap });
    const list = scrollList(layout, {
      width: QUESTS_PANEL.listWidth,
      height: QUESTS_PANEL.height,
      offset: listScroll,
      autoScroll: true,
    });
    listHost = list;
    const detailWidth = innerWidth() - QUESTS_PANEL.listWidth - UI_THEME.spacing.windowGap;
    detailList = scrollList(layout, { width: detailWidth, height: QUESTS_PANEL.height, autoScroll: true });

    if (entries.length === 0) {
      const empty = tab === "active" ? t("ui", "quests.emptyActive") : t("ui", "quests.emptyCompleted");
      text(list, empty, { color: UI_THEME.colors.muted });
      renderDetail();
      return;
    }

    for (const category of QUEST_CATEGORIES) {
      const group = entries.filter((entry) => entry.def.category === category.id);
      if (group.length === 0) continue;
      const box = collapsible(
        list,
        `${category.title} (${group.length})`,
        isCategoryOpen(category.id),
        (open) => openCategories.set(category.id, open),
      );
      for (const entry of group) addListItem(box, entry);
    }
    renderDetail();
  }

  function addListItem(parent: UINode, entry: QuestEntry) {
    let label = entry.def.title;
    if (entry.status === "failed") label = `[${t("ui", "quests.failed")}] ${label}`;
    else if (quests.isPinned(entry.def.id)) label = `• ${label}`;

    const item = button(
      parent,
      label,
      () => {
        selectedId = entry.def.id;
        renderDetail();
      },
      { selected: () => selectedId === entry.def.id },
    );
    item.size.width = pw(100);

    const stripe = stripeColorOf(entry);
    if (stripe) {
      item.style.shadow = {
        color: stripe,
        offset: { x: QUESTS_PANEL.stripeWidth, y: 0 },
        inset: true,
      };
    }
  }

  function stripeColorOf(entry: QuestEntry): RGBA | undefined {
    if (entry.status === "ready" || entry.status === "completed") return UI_THEME.colors.gain;
    if (entry.status === "failed") return UI_THEME.colors.lacking;
    return undefined;
  }

  function renderAll() {
    shownVersion = quests.version;
    shownTimeKey = buildTimeKey();
    listScroll = listHost?.scrollOffset.y ?? listScroll;
    renderTabs();
    renderList();
  }

  return {
    id: "quests",
    get title() {
      return t("ui", "quests.title");
    },
    get label() {
      return t("ui", "quests.label");
    },
    bar: "top",
    action: "toggleQuests",
    width: QUESTS_PANEL.width,
    height: QUESTS_PANEL.windowHeight,
    badge: () => quests.readyCount,
    onClose() {
      panelWindow = undefined;
      tabBarHost = undefined;
      bodyHost = undefined;
      listHost = undefined;
      detailList = undefined;
      listScroll = 0;
      shownVersion = -1;
      shownTimeKey = "";
    },
    build(content, window) {
      panelWindow = window;
      applyFocus();
      tabBarHost = column(content);
      bodyHost = row(content, { align: "start" });
      renderAll();
    },
    update() {
      const focused = applyFocus();
      const timeKey = buildTimeKey();
      if (focused || shownVersion !== quests.version || shownTimeKey !== timeKey) renderAll();
    },
  };
}
