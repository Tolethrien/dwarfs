import InputManager, { type ActionBinding } from "@engine/inputManager";
import { KEY } from "@engine/keys";

export const ACTIONS = {
  cameraUp: { key: KEY.w, mods: "NoMod" },
  cameraDown: { key: KEY.s, mods: "NoMod" },
  cameraLeft: { key: KEY.a, mods: "NoMod" },
  cameraRight: { key: KEY.d, mods: "NoMod" },
  zoomIn: { key: KEY.arrowUp, mods: "NoMod" },
  zoomOut: { key: KEY.arrowDown, mods: "NoMod" },
  aim: { mouse: "LEFT", mods: "NoMod" },
  select: { mouse: "LEFT", mods: "NoMod" },
  stopShooting: { key: KEY.escape, mods: "NoMod" },
  toggleBuild: { key: KEY.tab, mods: "NoMod" },
  toggleQuests: { key: KEY.j, mods: "NoMod" },
  cancelBuild: { key: KEY.escape, mods: "NoMod" },
  place: { mouse: "LEFT", mods: "NoMod" },
  rotateBuild: { mouse: "RIGHT", mods: "NoMod" },
  pilotLeft: { key: KEY.a, mods: "NoMod" },
  pilotRight: { key: KEY.d, mods: "NoMod" },
  pilotTrigger: { key: KEY.space, mods: "NoMod" },
  pilotCancel: { key: KEY.escape, mods: "NoMod" },
  skipStep: { key: KEY.space, mods: "NoMod" },
  quickSave: { key: KEY.f5, mods: "NoMod" },
  quickLoad: { key: KEY.f9, mods: "NoMod" },
  gameMenu: { key: KEY.escape, mods: "NoMod" },
  // dev-only for testing cutscenes, remove before final release
  pauseCutscene: { key: KEY.p, mods: "NoMod" },
} satisfies Record<string, ActionBinding>;

export type ActionName = keyof typeof ACTIONS;

export function bindActions() {
  for (const name of Object.keys(ACTIONS) as ActionName[])
    InputManager.bindAction({ name: name, ...ACTIONS[name] });
}
