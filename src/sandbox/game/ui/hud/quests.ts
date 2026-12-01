import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto, pw, px } from "@navi/units";
import { COLOR } from "@axiom/color";
import { UI_SHEET, UI_THEME } from "../../content/ui";
import type { ObjectiveProgress } from "../../quests/objective";
import type Quests from "../../systems/core/quests";
import type { QuestEntry } from "../../systems/core/quests";
import { hudSlot } from "../hud";
import { button, runClicked, UIButton } from "../elements/button";
import { column } from "../elements/column";
import { panelStyle } from "../elements/panel";
import { paragraph } from "../elements/paragraph";
import { row } from "../elements/row";
import { text } from "../elements/text";

export const TRACKER_LOOK = {
  width: 270,
  checkboxSize: 16,
  questGap: 8,
  itemGap: 4,
  dividerHeight: 2,
  titleSize: 18,
  labelWidth: 210,
  labelWidthProgress: 155,
};

export function formatQuestTime(hours: number) {
  const total = Math.ceil(hours);
  const days = Math.floor(total / 24);
  const rest = total % 24;
  if (days <= 0) return `${total}h`;
  if (rest <= 0) return `${days}d`;
  return `${days}d ${rest}h`;
}

export function formatObjectiveProgress(progress: ObjectiveProgress) {
  if (progress.text !== undefined) return progress.text;
  return `${progress.current} / ${progress.target}`;
}

export function objectiveCheckbox(parent: UINode, met: boolean, size: number) {
  return Navi.append(
    new UINode({
      size: { width: px(size), height: px(size) },
      input: "none",
      style: {
        backgroundColor: COLOR.WHITE,
        backgroundImage: UI_SHEET.image,
        backgroundImageCrop: met ? UI_SHEET.checkboxChecked.crop : UI_SHEET.checkboxEmpty.crop,
      },
    }),
    parent,
  );
}

export function trackerObjectiveRow(
  parent: UINode,
  label: string,
  met: boolean,
  progress?: ObjectiveProgress,
) {
  const line = row(parent, { align: "between", gap: UI_THEME.spacing.gap });
  const left = row(line, { fit: true, gap: UI_THEME.spacing.gap });
  objectiveCheckbox(left, met, TRACKER_LOOK.checkboxSize);
  paragraph(left, label, {
    color: met ? UI_THEME.paper.inkMuted : UI_THEME.paper.ink,
    maxWidth: progress ? TRACKER_LOOK.labelWidthProgress : TRACKER_LOOK.labelWidth,
  });
  if (progress) {
    text(line, formatObjectiveProgress(progress), {
      color: met ? UI_THEME.colors.gain : UI_THEME.paper.inkMuted,
      size: 13,
    });
  }
}

export function trackerDivider(parent: UINode) {
  const rule = UI_SHEET.dividerDarkThin;
  Navi.append(
    new UINode({
      size: { width: pw(100), height: px(TRACKER_LOOK.dividerHeight) },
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

export default class QuestsHud {
  private readonly panel: UINode;
  private readonly body: UINode;
  private collapsed = false;
  private shownVersion = -1;
  private shownTimeKey = "";

  constructor(
    private readonly quests: Quests,
    private readonly onOpen: (id: string) => void,
  ) {
    this.panel = Navi.append(
      new UINode({
        size: { width: px(TRACKER_LOOK.width), height: auto() },
        style: {
          ...panelStyle("hud"),
          layout: "stack",
          direction: "col",
          alignCross: "stretch",
          gap: TRACKER_LOOK.questGap,
        },
      }),
      hudSlot("topRightTracker"),
    );
    this.panel.tags.add("hud:quests");

    const head = row(this.panel, { align: "between" });
    text(head, "Quests", {
      color: UI_THEME.paper.inkRed,
      size: UI_THEME.text.header,
      font: UI_THEME.font.display,
    });
    button(
      head,
      () => (this.collapsed ? UI_THEME.collapsible.closed : UI_THEME.collapsible.open),
      () => this.toggleCollapsed(),
      { sprite: "dark", compact: true },
    );

    this.body = column(this.panel, TRACKER_LOOK.questGap);
    this.panel.setActive(false);
  }

  public update() {
    runClicked(this.panel);
    const timeKey = this.buildTimeKey();
    if (this.shownVersion === this.quests.version && this.shownTimeKey === timeKey) return;
    this.shownVersion = this.quests.version;
    this.shownTimeKey = timeKey;
    this.render();
  }

  public destroy() {
    if (this.panel.parent) Navi.remove(this.panel, this.panel.parent);
  }

  private toggleCollapsed() {
    this.collapsed = !this.collapsed;
    this.body.setActive(!this.collapsed);
    Navi.markLayoutDirty();
  }

  private buildTimeKey() {
    let key = "";
    for (const entry of this.quests.pinnedList) {
      const left = this.quests.hoursLeft(entry);
      if (left !== undefined) key += `${entry.def.id}:${Math.ceil(left)}|`;
    }
    return key;
  }

  private render() {
    const pinned = this.quests.pinnedList;
    const visible = pinned.length > 0;
    this.panel.setActive(visible);
    Navi.clear(this.body);
    if (!visible) {
      Navi.markLayoutDirty();
      return;
    }
    this.body.setActive(!this.collapsed);
    for (let index = 0; index < pinned.length; index++) {
      if (index > 0) trackerDivider(this.body);
      this.addQuest(pinned[index]);
    }
    Navi.markLayoutDirty();
  }

  private addQuest(entry: QuestEntry) {
    const ready = entry.status === "ready";
    const block = column(this.body, TRACKER_LOOK.itemGap);
    const titleButton = new UIButton(() => this.onOpen(entry.def.id), {
      size: { width: pw(100), height: auto() },
      input: "absorb",
      style: {
        backgroundColor: UI_THEME.colors.transparent,
        padding: { top: 2, right: 4, bottom: 2, left: 4 },
        transitionMs: UI_THEME.motion.hoverMs,
        layout: "stack",
        direction: "row",
        alignMain: "between",
        alignCross: "center",
        gap: UI_THEME.spacing.gap,
      },
      states: {
        hovered: { backgroundColor: UI_THEME.colors.rowHover },
        pressed: { backgroundColor: UI_THEME.colors.pressed, transitionMs: 0 },
      },
    });
    Navi.append(titleButton, block);
    text(titleButton, entry.def.title, {
      color: ready ? UI_THEME.colors.gain : UI_THEME.paper.ink,
      size: TRACKER_LOOK.titleSize,
      font: UI_THEME.font.display,
    });
    if (ready) {
      text(titleButton, "Ready", { color: UI_THEME.colors.gain, size: 13 });
    } else {
      const left = this.quests.hoursLeft(entry);
      if (left !== undefined) {
        text(titleButton, formatQuestTime(left), { color: UI_THEME.paper.inkMuted, size: 13 });
      }
    }
    for (const objective of entry.objectives) {
      trackerObjectiveRow(block, objective.label, objective.isMet(), objective.progress?.());
    }
  }
}
