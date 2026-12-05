import { contextBridge } from "electron";
import { WINDOW } from "./window";
import { DEBUG } from "./debug";
import { PROFILER } from "./profiler";
import { SAVE } from "./save";

export const API = {
  WINDOW,
  DEBUG,
  PROFILER,
  SAVE,
};
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("API", API);
  } catch (error) {
    console.error(error);
  }
}
