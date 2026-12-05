import Navi from "@navi/navi";
import UINode from "@navi/node";
import { Tweens } from "@navi/tween";
import { auto, px } from "@navi/units";
import Easing from "@axiom/easing";
import { t } from "../content/locales";
import { UI_THEME } from "../content/ui";
import { summaryOf, type SaveSummary } from "../save/saveFile";
import type { SaveRef } from "../save/saveGame";
import type { SaveFileInfo } from "../../../types/save";
import { button } from "./elements/button";
import { column } from "./elements/column";
import { confirm } from "./elements/confirm";
import { panelStyle } from "./elements/panel";
import { paragraph } from "./elements/paragraph";
import { row } from "./elements/row";
import { scrollList } from "./elements/scrollList";
import { text } from "./elements/text";
import { UIWindow } from "./elements/window";

const SAVES_UI = {
  width: 520,
  listHeight: 360,
  menuWidth: 340,
  windowPadding: { top: 6, right: 10, bottom: 12, left: 10 },
  menuPadding: { top: 10, right: 16, bottom: 16, left: 16 },
  menuGap: 12,
  deleteWidth: 30,
  // scrollList(paper: true) chrome: bar(10) + gap(6) + hostPad(20) + listPad(10)
  scrollChrome: 46,
  indicator: {
    minMs: 700,
    fadeMs: 350,
    textSize: UI_THEME.text.body * 2,
    padding: { top: 14, right: 24, bottom: 14, left: 24 },
  },
};

export interface SavesOptions {
  // in a game: its own saves first, the other games one step back
  slot?: string;
  owner?: UIWindow;
  load: (save: SaveRef) => void;
  onChanged?: () => void;
}

// the games (slots), newest first, and the saves of one of them; read from the disk every time it opens
export class SavesWindow {
  private readonly window: UIWindow;
  private shown = 0;
  private cameFromSlots = false;

  constructor(private readonly options: SavesOptions) {
    this.window = new UIWindow({
      kind: "modal",
      width: SAVES_UI.width,
      title: () => t("menu", "saves.title"),
      dim: true,
      owner: options.owner,
    });
  }

  public get isOpen() {
    return this.window.isOpen;
  }

  public open() {
    this.cameFromSlots = false;
    if (this.options.slot === undefined) void this.showSlots();
    else void this.showSlot(this.options.slot);
  }

  public update() {
    this.window.update();
  }

  public close() {
    this.shown++;
    this.window.close();
  }

  private async showSlots() {
    const shown = ++this.shown;
    const slots = await window.API.SAVE.slots();
    const root = this.fresh(shown);
    if (root === undefined) return;
    if (slots.length === 0) {
      paragraph(root, t("menu", "saves.noSaves"));
    } else {
      const list = this.scrollArea(root);
      const entryWidth = this.entryButtonWidth();
      for (const slot of slots) {
        const summary = summaryOf(slot.latest.head);
        const label = summary
          ? `${summary.director || t("menu", "saves.director")} · ${whenOf(summary)}`
          : t("menu", "saves.broken");
        const line = row(list, { align: "between" });
        const pick = button(line, label, () => {
          this.cameFromSlots = true;
          void this.showSlot(slot.slot);
        });
        pick.size.width = px(entryWidth);
        button(line, "", () => this.askDeleteSlot(slot.slot), { sprite: "close" });
      }
    }
    const footer = row(root, { align: "between" });
    button(footer, () => t("menu", "back"), () => this.close(), { compact: true });
  }

  private async showSlot(slot: string) {
    const shown = ++this.shown;
    const saves = await window.API.SAVE.list(slot);
    const root = this.fresh(shown);
    if (root === undefined) return;
    if (saves.length === 0) {
      paragraph(root, t("menu", "saves.noSaves"));
    } else {
      const list = this.scrollArea(root);
      const entryWidth = this.entryButtonWidth();
      for (const save of saves) {
        const summary = summaryOf(save.head);
        const line = row(list, { align: "between" });
        const pick = button(line, labelOf(save, summary), () => this.options.load({ slot: slot, name: save.name }), {
          disabled: summary === undefined,
        });
        pick.size.width = px(entryWidth);
        button(line, "", () => this.askDeleteSave(slot, save.name), { sprite: "close" });
      }
    }
    const footer = row(root, { align: "between" });
    button(
      footer,
      () => t("menu", "back"),
      () => {
        if (this.cameFromSlots) void this.showSlots();
        else this.close();
      },
      { compact: true },
    );
    if (!this.cameFromSlots) {
      button(footer, () => t("menu", "saves.games"), () => void this.showSlots(), { compact: true });
    }
  }

  private askDeleteSlot(slot: string) {
    confirm(this.window, t("menu", "saves.deleteSlotQuestion"), () => void this.deleteSlot(slot));
  }

  private askDeleteSave(slot: string, name: string) {
    confirm(this.window, t("menu", "saves.deleteSaveQuestion"), () => void this.deleteSave(slot, name));
  }

  private async deleteSlot(slot: string) {
    await window.API.SAVE.removeSlot(slot);
    this.options.onChanged?.();
    await this.showSlots();
  }

  private async deleteSave(slot: string, name: string) {
    await window.API.SAVE.remove(slot, name);
    const remaining = await window.API.SAVE.list(slot);
    if (remaining.length === 0) await window.API.SAVE.removeSlot(slot);
    this.options.onChanged?.();
    if (remaining.length === 0 && this.cameFromSlots) await this.showSlots();
    else await this.showSlot(slot);
  }

  private listWidth() {
    const winPad = UI_THEME.panel.window.padding;
    const ownPad = SAVES_UI.windowPadding;
    return SAVES_UI.width - winPad.left - winPad.right - ownPad.left - ownPad.right;
  }

  private entryButtonWidth() {
    return this.listWidth() - SAVES_UI.scrollChrome - SAVES_UI.deleteWidth - UI_THEME.spacing.gap;
  }

  private scrollArea(root: UINode) {
    return scrollList(root, { width: this.listWidth(), height: SAVES_UI.listHeight, autoScroll: true });
  }

  // the newest request only, and never after the owner closed while we waited for disk
  private fresh(shown: number): UINode | undefined {
    if (shown !== this.shown) return undefined;
    if (this.options.owner && !this.options.owner.isOpen) return undefined;
    const content = this.window.open();
    this.window.clear();
    return column(content, UI_THEME.spacing.windowGap, SAVES_UI.windowPadding);
  }
}

function labelOf(save: SaveFileInfo, summary: SaveSummary | undefined) {
  if (summary === undefined) return t("menu", "saves.broken");
  return `${t("menu", `saves.kinds.${save.kind}`)} · ${whenOf(summary)} · ${new Date(summary.savedAt).toLocaleString()}`;
}

function whenOf(summary: SaveSummary) {
  return t("menu", "saves.when", { day: summary.day, hour: String(summary.hour).padStart(2, "0") });
}

export interface GameMenuActions {
  save: () => void;
  load: () => void;
  quit: () => void;
  onClose: () => void;
}

// under Esc in the game: back to it, save, load, out to the main menu
export class GameMenuUI {
  public readonly window: UIWindow;

  constructor(private readonly actions: GameMenuActions) {
    this.window = new UIWindow({
      kind: "modal",
      width: SAVES_UI.menuWidth,
      title: () => t("menu", "game.title"),
      dim: true,
      blur: true,
      onClose: () => actions.onClose(),
    });
  }

  public get isOpen() {
    return this.window.isOpen;
  }

  public open() {
    const list = column(this.window.open(), SAVES_UI.menuGap, SAVES_UI.menuPadding);
    button(list, () => t("menu", "game.resume"), () => this.window.close(), { selected: true });
    button(list, () => t("menu", "game.save"), () => this.actions.save());
    button(list, () => t("menu", "game.load"), () => this.actions.load());
    button(list, () => t("menu", "game.quit"), () => this.actions.quit());
  }

  public update() {
    this.window.update();
  }
}

export class SaveIndicator {
  private readonly node: UINode;
  private shownAt = 0;

  constructor() {
    const cfg = SAVES_UI.indicator;
    const margin = UI_THEME.spacing.screenMargin;
    this.node = Navi.append(
      new UINode({
        position: { x: px(margin), y: px(margin) },
        size: { width: auto(), height: auto() },
        input: "none",
        style: {
          ...panelStyle("hud"),
          anchorX: "start",
          anchorY: "end",
          padding: cfg.padding,
          zIndex: UI_THEME.toast.zIndex,
        },
      }),
    );
    text(this.node, () => t("menu", "saving"), {
      color: UI_THEME.colors.text,
      size: cfg.textSize,
    });
    this.node.setActive(false);
  }

  public show() {
    this.shownAt = performance.now();
    this.node.stopAllTweens();
    this.node.motion.alpha = 1;
    this.node.setActive(true);
  }

  public hide() {
    const cfg = SAVES_UI.indicator;
    const elapsed = performance.now() - this.shownAt;
    const holdMs = Math.max(0, cfg.minMs - elapsed);
    const fade = Tweens.fadeOut(cfg.fadeMs, Easing.linear, () => this.node.setActive(false));
    this.node.stopAllTweens();
    this.node.play(holdMs > 0 ? Tweens.after(holdMs, fade) : fade);
  }

  public destroy() {
    this.node.stopAllTweens();
    if (this.node.parent) Navi.remove(this.node, this.node.parent);
  }
}
