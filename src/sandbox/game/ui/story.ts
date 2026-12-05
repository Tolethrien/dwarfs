import Navi from "@navi/navi";
import UINode from "@navi/node";
import { Tweens } from "@navi/tween";
import { auto, ph, pw, px, type Unit } from "@navi/units";
import { COLOR } from "@axiom/color";
import { t } from "../content/locales";
import { UI_THEME } from "../content/ui";
import type { ObjectiveProgress } from "../quests/objective";
import { button, runClicked } from "./elements/button";
import { column } from "./elements/column";
import { divider } from "./elements/divider";
import { input } from "./elements/input";
import { panelStyle } from "./elements/panel";
import { row } from "./elements/row";
import { text } from "./elements/text";
import { paragraph } from "./elements/paragraph";
import { UIWindow } from "./elements/window";
import { UICurtain } from "./elements/curtain";
import { formatObjectiveProgress, TRACKER_LOOK, trackerDivider, trackerObjectiveRow } from "./hud/quests";
import { CoroutineAnswer } from "@engine/coroutines/coroutine";

// fromBottom: the offer button's bottom edge, in percent of the screen's height; letterbox: the
// black strips over and under the view while the player has no control; skip: the corner button's
// distance from the screen's top right; checklistTop: below the Skip button at top-right
const STORY_UI = {
  popup: { width: 460 },
  directive: { width: 560, inputWidth: 320, maxLength: 24 },
  fromBottom: 25,
  pulse: { amount: 0.04, ms: 1400 },
  letterbox: { height: 64, outMs: 500 },
  skip: { margin: 16 },
  checklist: { top: 72, hintWidth: 230 },
};

export interface StoryChecklistItem {
  readonly label: string;
  done(): boolean;
  progress?(): ObjectiveProgress | undefined;
}

export interface StoryChecklist {
  readonly title: string;
  readonly items: readonly StoryChecklistItem[];
}

export interface StoryPopup {
  title: string;
  lines: string[];
}

export interface StoryDirective {
  title: string;
  salutation: string;
  lines: string[];
  signature?: string;
  hint?: { title: string; text: string };
  divider: string;
  prompt: string;
  placeholder: string;
  confirm: string;
  defaultName: string;
  maxLength?: number;
}

export default class StoryUI {
  public readonly curtain: UICurtain;
  // its own, a fast-forwarded script would drop the shared one in the middle of the skip
  public readonly skipCurtain = new UICurtain(false);
  private readonly offerBar: UINode;
  private readonly checklistPanel: UINode;
  private readonly checklistBody: UINode;
  private readonly titleCard: UINode;
  private letterbox: UINode[] = [];
  private readonly skip: UINode;
  private onSkip: (() => void) | undefined;
  private window: UIWindow | undefined;
  private onWindowUpdate: (() => void) | undefined;
  // one over another window is run by that window's update
  private owned = false;
  private checklist: StoryChecklist | undefined;
  private currentHint: string | undefined;
  private checklistSignature = "";

  constructor(startDark = false) {
    this.curtain = new UICurtain(startDark);
    const skip = STORY_UI.skip;
    this.skip = Navi.append(
      new UINode({
        position: { x: px(skip.margin), y: px(skip.margin) },
        size: { width: auto(), height: auto() },
        style: { anchorX: "end", anchorY: "start", backgroundColor: UI_THEME.colors.transparent, zIndex: 2 },
      }),
    );
    button(this.skip, () => t("common", "buttons.skip"), () => this.onSkip?.());
    this.skip.setActive(false);
    this.offerBar = createOfferBar(ph(STORY_UI.fromBottom));
    this.checklistPanel = Navi.append(
      new UINode({
        position: { x: px(UI_THEME.spacing.screenMargin), y: px(STORY_UI.checklist.top) },
        size: { width: px(TRACKER_LOOK.width), height: auto() },
        input: "none",
        style: {
          anchorX: "end",
          anchorY: "start",
          zIndex: 2,
          ...panelStyle("hud"),
          layout: "stack",
          direction: "col",
          alignCross: "stretch",
          gap: TRACKER_LOOK.questGap,
        },
      }),
    );
    this.checklistPanel.tags.add("story:checklist");
    text(this.checklistPanel, () => t("common", "labels.objectives"), {
      color: UI_THEME.paper.inkRed,
      size: UI_THEME.text.header,
      font: UI_THEME.font.display,
    });
    this.checklistBody = column(this.checklistPanel, TRACKER_LOOK.itemGap);
    this.checklistPanel.setActive(false);
    this.titleCard = Navi.append(
      new UINode({
        position: { x: px(0), y: px(0) },
        size: { width: auto(), height: auto() },
        input: "ignore",
        style: {
          anchorX: "center",
          anchorY: "center",
          backgroundColor: UI_THEME.colors.transparent,
          zIndex: 2,
        },
      }),
    );
    this.titleCard.setActive(false);
  }

  public update() {
    this.onWindowUpdate?.();
    if (!this.owned) this.window?.update();
    runClicked(this.offerBar, this.skip);
    this.syncChecklist();
  }

  public showSkip(onSkip: (() => void) | undefined) {
    this.onSkip = onSkip;
    this.skip.setActive(onSkip !== undefined);
  }

  // it closes only by its button; over a window, it holds that window's input off and keeps it open
  public popup(popup: StoryPopup, over?: UIWindow) {
    const closed = new CoroutineAnswer<void>(() => window.close(), "popup");
    const window = new UIWindow({
      kind: "modal",
      width: STORY_UI.popup.width,
      title: popup.title,
      dim: true,
      blur: true,
      required: true,
      owner: over,
      onClose: () => {
        this.window = undefined;
        closed.give();
      },
    });
    this.window = window;
    this.owned = over !== undefined;
    const content = window.open();
    for (const line of popup.lines) paragraph(content, line);
    button(content, t("common", "buttons.gotIt"), () => window.close());
    return closed;
  }

  public directive(directive: StoryDirective) {
    let signed = directive.defaultName;
    const done = new CoroutineAnswer<string>(() => {
      window.close();
      return signed;
    }, "directive");
    const window = new UIWindow({
      kind: "modal",
      width: STORY_UI.directive.width,
      title: directive.title,
      paper: true,
      dim: true,
      blur: true,
      required: true,
      onClose: () => {
        this.window = undefined;
        this.onWindowUpdate = undefined;
        done.give(signed);
      },
    });
    this.window = window;
    this.owned = false;
    const content = window.open();
    const paper = UI_THEME.paper;
    text(content, directive.salutation, {
      color: paper.inkRed,
      size: UI_THEME.text.header,
      font: UI_THEME.font.display,
    });
    for (const line of directive.lines) paragraph(content, line, { color: paper.ink });
    if (directive.signature !== undefined) paragraph(content, directive.signature, { color: paper.inkRed });
    if (directive.hint !== undefined) {
      divider(content, directive.hint.title, true);
      paragraph(content, directive.hint.text, { color: paper.inkMuted });
    }
    divider(content, directive.divider, true);
    paragraph(content, directive.prompt, { color: paper.inkMuted });
    const trySign = () => {
      const trimmed = field.value.trim();
      if (trimmed.length === 0) return;
      signed = trimmed;
      window.close();
    };
    const form = row(content, { align: "between" });
    const field = input(form, {
      placeholder: directive.placeholder,
      maxLength: directive.maxLength ?? STORY_UI.directive.maxLength,
      width: STORY_UI.directive.inputWidth,
      paper: true,
      keepOnBlur: true,
      submit: trySign,
    });
    const confirm = button(form, directive.confirm, trySign, { sprite: "red", disabled: true });
    this.onWindowUpdate = () => {
      confirm.input = field.value.trim().length > 0 ? "absorb" : "disabled";
    };
    return done;
  }

  public offer(label: string) {
    Navi.clear(this.offerBar);
    this.offerBar.setActive(true);
    const pressed = new CoroutineAnswer<void>(() => this.hideOffer(), label);
    button(this.offerBar, label, () => pressed.give(), { big: true, pulse: STORY_UI.pulse, sprite: "red" });
    return pressed;
  }

  public showTitle(line: string) {
    Navi.clear(this.titleCard);
    text(this.titleCard, line, {
      color: UI_THEME.paper.inkCream,
      size: UI_THEME.text.title,
      font: UI_THEME.font.display,
    });
    this.titleCard.setActive(true);
  }

  public hideTitle() {
    Navi.clear(this.titleCard);
    this.titleCard.setActive(false);
  }

  public setChecklist(checklist: StoryChecklist | undefined) {
    this.checklist = checklist;
    this.checklistSignature = "";
    this.syncChecklist();
  }

  public hint(line: string | undefined) {
    if (this.currentHint === line) return;
    this.currentHint = line;
    this.checklistSignature = "";
    this.syncChecklist();
  }

  public hide() {
    this.hideTitle();
    this.hideOffer();
    this.currentHint = undefined;
    this.checklistSignature = "";
    this.syncChecklist();
  }

  public clearChecklist() {
    this.checklist = undefined;
    this.currentHint = undefined;
    this.checklistSignature = "";
    this.syncChecklist();
  }

  public openLetterbox() {
    const letterbox = STORY_UI.letterbox;
    this.letterbox = (["start", "end"] as const).map((edge) =>
      Navi.append(
        new UINode({
          size: { width: pw(100), height: px(letterbox.height) },
          input: "ignore",
          style: { anchorX: "center", anchorY: edge, backgroundColor: COLOR.BLACK },
        }),
      ),
    );
  }

  public closeLetterbox() {
    const letterbox = STORY_UI.letterbox;
    for (const [index, strip] of this.letterbox.entries()) {
      const away = index === 0 ? -letterbox.height : letterbox.height;
      strip.play(Tweens.slideOut({ x: 0, y: away }, letterbox.outMs, undefined, () => Navi.remove(strip, Navi.root)));
    }
    this.letterbox = [];
  }

  public destroy() {
    this.onWindowUpdate = undefined;
    this.window?.close();
    this.hideTitle();
    Navi.remove(this.titleCard, Navi.root);
    Navi.remove(this.offerBar, Navi.root);
    Navi.remove(this.checklistPanel, Navi.root);
    Navi.remove(this.skip, Navi.root);
    for (const strip of this.letterbox) if (strip.parent) Navi.remove(strip, Navi.root);
    this.curtain.destroy();
    this.skipCurtain.destroy();
  }

  private hideOffer() {
    Navi.clear(this.offerBar);
    this.offerBar.setActive(false);
  }

  private syncChecklist() {
    const visible = this.checklist !== undefined || this.currentHint !== undefined;
    if (!visible) {
      if (!this.checklistPanel.active) return;
      Navi.clear(this.checklistBody);
      this.checklistPanel.setActive(false);
      this.checklistSignature = "";
      Navi.markLayoutDirty();
      return;
    }
    const signature = this.buildChecklistSignature();
    if (this.checklistPanel.active && signature === this.checklistSignature) return;
    this.checklistSignature = signature;
    this.renderChecklist();
  }

  private buildChecklistSignature() {
    let sig = `${this.checklist?.title ?? ""}|${this.currentHint ?? ""}|`;
    if (this.checklist) {
      for (const item of this.checklist.items) {
        const progress = item.progress?.();
        const progText = progress ? formatObjectiveProgress(progress) : "";
        sig += `${item.done() ? "1" : "0"}:${progText}|`;
      }
    }
    return sig;
  }

  private renderChecklist() {
    Navi.clear(this.checklistBody);
    this.checklistPanel.setActive(true);
    if (this.checklist) {
      text(this.checklistBody, this.checklist.title, {
        color: UI_THEME.paper.ink,
        size: TRACKER_LOOK.titleSize,
        font: UI_THEME.font.display,
      });
      for (const item of this.checklist.items) {
        trackerObjectiveRow(this.checklistBody, item.label, item.done(), item.progress?.());
      }
    }
    if (this.currentHint !== undefined) {
      if (this.checklist) trackerDivider(this.checklistBody);
      paragraph(this.checklistBody, this.currentHint, {
        color: UI_THEME.paper.inkRed,
        maxWidth: STORY_UI.checklist.hintWidth,
      });
    }
    Navi.markLayoutDirty();
  }
}

function createOfferBar(y: Unit) {
  const bar = Navi.append(
    new UINode({
      position: { x: px(0), y: y },
      size: { width: auto(), height: auto() },
      style: {
        anchorX: "center",
        anchorY: "end",
        backgroundColor: UI_THEME.colors.transparent,
        layout: "stack",
        direction: "row",
        alignCross: "center",
        gap: UI_THEME.spacing.windowGap,
        zIndex: 1,
      },
    }),
  );
  bar.setActive(false);
  return bar;
}
