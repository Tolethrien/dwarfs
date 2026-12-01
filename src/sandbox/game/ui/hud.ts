import Navi from "@navi/navi";
import UINode from "@navi/node";
import { Tweens } from "@navi/tween";
import { auto, ph, pw, px } from "@navi/units";
import { UI_THEME } from "../content/ui";

export type HudSlot =
  | "topLeft"
  | "topCenter"
  | "topRightBar"
  | "topRightUnder"
  | "topRightTracker"
  | "bottomLeft"
  | "bottomRight";
export type HudArea = "topLeft" | "topCenter" | "topRight" | "bottomLeft" | "bottomRight";

let layer: UINode | undefined;
let topRight: UINode | undefined;
let hudShown = true;
const slots = new Map<HudSlot, UINode>();
const hosts = new Map<HudArea, UINode>();
const pinned = new Set<HudArea>();

export function hudLayer() {
  if (!layer) {
    layer = Navi.append(
      new UINode({
        size: { width: pw(100), height: ph(100) },
        input: "none",
        style: { backgroundColor: UI_THEME.colors.transparent },
      }),
    );
    layer.tags.add("hud");
  }
  return layer;
}

export function showHud(shown: boolean, fadeMs?: number) {
  const root = hudLayer();
  const wasShown = hudShown;
  hudShown = shown;
  if (!shown) {
    root.stopAllTweens();
    syncHud();
    return undefined;
  }
  syncHud();
  if (fadeMs !== undefined && !wasShown) {
    root.stopAllTweens();
    return root.play(Tweens.fadeIn(fadeMs));
  }
  return undefined;
}

export function pinHudSlot(area: HudArea, on: boolean) {
  if (on) pinned.add(area);
  else pinned.delete(area);
  syncHud();
}

export function hudSlot(slot: HudSlot) {
  const existing = slots.get(slot);
  if (existing) return existing;
  if (slot === "topRightBar" || slot === "topRightUnder" || slot === "topRightTracker") {
    createTopRight();
    return slots.get(slot) as UINode;
  }
  const node = createSlot(slot);
  slots.set(slot, node);
  return node;
}

function hostOf(area: HudArea) {
  const existing = hosts.get(area);
  if (existing) return existing;
  const host = Navi.append(
    new UINode({
      size: { width: pw(100), height: ph(100) },
      input: "none",
      style: { backgroundColor: UI_THEME.colors.transparent },
    }),
    hudLayer(),
  );
  hosts.set(area, host);
  syncHost(area, host);
  return host;
}

function syncHud() {
  const root = hudLayer();
  root.setActive(hudShown || pinned.size > 0);
  for (const [area, host] of hosts) syncHost(area, host);
}

function syncHost(area: HudArea, host: UINode) {
  const isPinned = pinned.has(area);
  host.setActive(hudShown || isPinned);
  host.style.zIndex = !hudShown && isPinned ? 2 : 0;
}

function createTopRight() {
  if (topRight) return;
  const margin = UI_THEME.spacing.screenMargin;
  topRight = Navi.append(
    new UINode({
      position: { x: px(margin), y: px(margin) },
      size: { width: auto(), height: auto() },
      input: "none",
      style: {
        anchorX: "end",
        anchorY: "start",
        backgroundColor: UI_THEME.colors.transparent,
        layout: "stack",
        direction: "col",
        alignCross: "end",
        gap: UI_THEME.spacing.gap,
      },
    }),
    hostOf("topRight"),
  );
  topRight.tags.add("hud:topRight");
  const rowStyle = {
    backgroundColor: UI_THEME.colors.transparent,
    layout: "stack" as const,
    direction: "row" as const,
    alignCross: "center" as const,
    gap: UI_THEME.spacing.gap,
  };
  const bar = Navi.append(new UINode({ size: { width: auto(), height: auto() }, input: "none", style: rowStyle }), topRight);
  const under = Navi.append(new UINode({ size: { width: auto(), height: auto() }, input: "none", style: rowStyle }), topRight);
  const tracker = Navi.append(
    new UINode({
      size: { width: auto(), height: auto() },
      input: "none",
      style: {
        backgroundColor: UI_THEME.colors.transparent,
        layout: "stack",
        direction: "col",
        alignCross: "end",
        gap: UI_THEME.spacing.gap,
      },
    }),
    topRight,
  );
  bar.tags.add("hud:topRightBar");
  under.tags.add("hud:topRightUnder");
  tracker.tags.add("hud:topRightTracker");
  slots.set("topRightBar", bar);
  slots.set("topRightUnder", under);
  slots.set("topRightTracker", tracker);
}

function createSlot(slot: Exclude<HudSlot, "topRightBar" | "topRightUnder" | "topRightTracker">) {
  const margin = UI_THEME.spacing.screenMargin;
  const config = {
    topLeft: { x: margin, y: margin, anchorX: "start", anchorY: "start", direction: "col", alignCross: "start" },
    topCenter: { x: 0, y: margin, anchorX: "center", anchorY: "start", direction: "col", alignCross: "center" },
    bottomLeft: { x: margin, y: margin, anchorX: "start", anchorY: "end", direction: "row", alignCross: "end" },
    bottomRight: { x: margin, y: margin, anchorX: "end", anchorY: "end", direction: "row", alignCross: "end" },
  } as const;
  const place = config[slot];
  const node = Navi.append(
    new UINode({
      position: { x: px(place.x), y: px(place.y) },
      size: { width: auto(), height: auto() },
      input: "none",
      style: {
        anchorX: place.anchorX,
        anchorY: place.anchorY,
        backgroundColor: UI_THEME.colors.transparent,
        layout: "stack",
        direction: place.direction,
        alignCross: place.alignCross,
        gap: UI_THEME.spacing.gap,
      },
    }),
    hostOf(slot),
  );
  node.tags.add(`hud:${slot}`);
  return node;
}
