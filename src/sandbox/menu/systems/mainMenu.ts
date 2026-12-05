import Navi from "@navi/navi";
import UINode from "@navi/node";
import { auto, px } from "@navi/units";
import PragmaSystem from "@pragma/system";
import AxiomMath from "@axiom/math";
import { i18n, t, type LocaleID } from "../../game/content/locales";
import { UI_THEME } from "../../game/content/ui";
import { UIWindow } from "../../game/ui/elements/window";
import { column } from "../../game/ui/elements/column";
import { button, runClicked } from "../../game/ui/elements/button";
import { text } from "../../game/ui/elements/text";
import { paragraph } from "../../game/ui/elements/paragraph";
import { SavesWindow } from "../../game/ui/saves";
import type { SaveRef } from "../../game/save/saveGame";

const MAIN_MENU = {
  width: 440,
  padding: { top: 12, right: 20, bottom: 20, left: 20 },
  gap: 12,
  seed: { min: 1, max: 2_147_483_647 },
  // the loading text gets drawn and shown before the generation freezes the frame
  framesBeforeStart: 2,
  locales: [
    { id: "en" as LocaleID, label: "EN" },
    { id: "pl" as LocaleID, label: "PL" },
  ],
};

export default class MainMenu extends PragmaSystem {
  private readonly window = new UIWindow({
    kind: "modal",
    width: MAIN_MENU.width,
    title: "Krasiokopalnia",
    titleGradient: {
      from: UI_THEME.paper.inkCream,
      to: UI_THEME.paper.inkCream,
    },
    required: true,
  });
  private localeBar: UINode | undefined;
  private leaving = false;
  private fillSeq = 0;
  private readonly saves = new SavesWindow({
    owner: this.window,
    load: (save) => this.startLoad(save),
    onChanged: () => void this.fill(),
  });

  constructor(
    internal: InternalPSProps,
    private readonly newGame: (seed: number) => void,
    private readonly loadGame: (save: SaveRef) => void,
  ) {
    super(internal);
  }

  awake(): void {
    void this.fill();

    const margin = UI_THEME.spacing.screenMargin;
    this.localeBar = Navi.append(
      new UINode({
        position: { x: px(margin), y: px(margin) },
        size: { width: auto(), height: auto() },
        style: {
          anchorX: "end",
          anchorY: "start",
          backgroundColor: UI_THEME.colors.transparent,
          layout: "stack",
          direction: "row",
          alignCross: "center",
          gap: UI_THEME.spacing.gap,
          zIndex: 2,
        },
      }),
    );
    for (const locale of MAIN_MENU.locales) {
      button(this.localeBar, locale.label, () => i18n.setLocale(locale.id), {
        compact: true,
        selected: () => i18n.getLocale() === locale.id,
      });
    }
  }

  update(): void {
    this.window.update();
    if (this.localeBar !== undefined) runClicked(this.localeBar);
  }

  destroy(): void {
    this.window.close();
    if (this.localeBar !== undefined) {
      Navi.remove(this.localeBar, Navi.root);
      this.localeBar = undefined;
    }
  }

  // Continue only with saves on disk; Load stays visible, grayed out when empty
  private async fill() {
    const seq = ++this.fillSeq;
    const [slots, location] = await Promise.all([window.API.SAVE.slots(), window.API.SAVE.location()]);
    if (this.leaving || seq !== this.fillSeq) return;
    const newest = slots[0]?.latest;
    const content = this.window.open();
    this.window.clear();
    const list = column(content, MAIN_MENU.gap, MAIN_MENU.padding);
    if (newest) button(list, () => t("menu", "continue"), () => this.startLoad({ slot: slots[0].slot, name: newest.name }));
    button(list, () => t("menu", "newGame"), () => this.startNewGame());
    button(list, () => t("menu", "loadGame"), () => this.saves.open(), { disabled: newest === undefined });
    button(list, () => t("menu", "quit"), () => window.close());
    if (location.fallback) paragraph(list, t("menu", "fallback", { folder: location.folder }));
  }

  private startNewGame() {
    const seed = AxiomMath.randomInt(MAIN_MENU.seed.min, MAIN_MENU.seed.max);
    const newGame = this.newGame;
    this.leave(t("menu", "generating"), () => newGame(seed));
  }

  private startLoad(save: SaveRef) {
    const loadGame = this.loadGame;
    this.leave(t("menu", "loading"), () => loadGame(save));
  }

  private leave(message: string, start: () => void) {
    if (this.leaving) return;
    this.leaving = true;
    this.localeBar?.setActive(false);
    this.saves.close();
    this.window.clear();
    const content = this.window.open();
    text(content, message);
    this.startCoroutine(function* (co) {
      yield co.waitFrames(MAIN_MENU.framesBeforeStart);
      // the scene can't be removed while it is being updated: the start waits for the frame's end
      queueMicrotask(start);
    });
  }
}
