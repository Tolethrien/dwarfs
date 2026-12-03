import { app, ipcMain } from "electron";
import {
  profilerWindow,
  sendToProfiler,
  setProfilerTitleBarColors,
} from "../windows/profiler";
import { registerLogIPC } from "./log";
import { registerWatchIPC } from "./watch";
import { registerCommandIPC } from "./command";
import { registerTweakIPC } from "./tweak";
import { registerRecordIPC } from "./record";

const DEBUG_CHANNELS = [
  "debug:performance",
  "debug:aurora",
  "debug:coroutines",
  "debug:game",
] as const;

export function registerDebugIPC() {
  DEBUG_CHANNELS.forEach((channel) => {
    ipcMain.on(channel, (_, data) => sendToProfiler(channel, data));
  });
  registerLogIPC();
  registerWatchIPC();
  registerCommandIPC();
  registerTweakIPC();
  registerRecordIPC();
  ipcMain.on("profiler:setTitleBarColors", (_, colors) =>
    setProfilerTitleBarColors(colors),
  );
  ipcMain.handle(
    "debug:getProfilerState",
    () => profilerWindow !== undefined && !profilerWindow.isDestroyed(),
  );
  ipcMain.handle("debug:getGpuInfo", () => app.getGPUInfo("complete"));
}
