// the game, preload and main share these: the files' names and folders are main's, the bytes are the game's
export type SaveKind = "manual" | "auto" | "quick" | "check";

export interface SaveLocation {
  folder: string;
  // the game's own folder can't be written, the saves are in the user's data instead
  fallback: boolean;
}

export interface SaveFileInfo {
  name: string;
  kind: SaveKind;
  modified: number;
  // the file's first bytes, enough for the game to read its header
  head: Uint8Array;
}

export interface SaveSlotInfo {
  slot: string;
  modified: number;
  latest: SaveFileInfo;
}
