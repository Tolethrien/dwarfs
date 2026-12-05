import { ipcRenderer } from "electron";
import type { SaveFileInfo, SaveKind, SaveLocation, SaveSlotInfo } from "../types/save";

export const SAVE = {
  location: () => ipcRenderer.invoke("save:location") as Promise<SaveLocation>,
  newSlot: (seed: number) => ipcRenderer.invoke("save:newSlot", seed) as Promise<string>,
  slots: () => ipcRenderer.invoke("save:slots") as Promise<SaveSlotInfo[]>,
  list: (slot: string) => ipcRenderer.invoke("save:list", slot) as Promise<SaveFileInfo[]>,
  // the file's name, as main gave it
  write: (slot: string, kind: SaveKind, bytes: Uint8Array) =>
    ipcRenderer.invoke("save:write", slot, kind, bytes) as Promise<string>,
  read: (slot: string, name: string) => ipcRenderer.invoke("save:read", slot, name) as Promise<Uint8Array>,
  remove: (slot: string, name: string) => ipcRenderer.invoke("save:delete", slot, name) as Promise<void>,
  removeSlot: (slot: string) => ipcRenderer.invoke("save:deleteSlot", slot) as Promise<void>,
};
