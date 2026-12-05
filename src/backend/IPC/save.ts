import { app, ipcMain } from "electron";
import fs from "fs";
import path from "path";
import type { SaveFileInfo, SaveKind, SaveLocation, SaveSlotInfo } from "../../types/save";

// rotation: how many of a kind a slot keeps, the oldest is written over
const SAVES = {
  folder: "saves",
  devFolder: path.join(".gamedata", "saves"),
  extension: ".mao",
  headBytes: 4096,
  rotation: { quick: 5, auto: 3, check: 1 } as Partial<Record<SaveKind, number>>,
  probe: ".write-test",
};

const KINDS: SaveKind[] = ["manual", "auto", "quick", "check"];

let location: SaveLocation | undefined;
let tempSeq = 0;
const slotLocks = new Map<string, Promise<unknown>>();

interface ScannedSave {
  name: string;
  kind: SaveKind;
  modified: number;
  file: string;
}

export function registerSaveIPC() {
  ipcMain.handle("save:location", () => saveLocation());
  ipcMain.handle("save:newSlot", (_, seed: number) => newSlot(seed));
  ipcMain.handle("save:slots", () => slots());
  ipcMain.handle("save:list", (_, slot: string) => list(slot));
  ipcMain.handle("save:write", (_, slot: string, kind: SaveKind, bytes: Uint8Array) =>
    serialized(slot, () => write(slot, kind, bytes)),
  );
  ipcMain.handle("save:read", (_, slot: string, name: string) => fs.promises.readFile(filePath(slot, name)));
  ipcMain.handle("save:delete", (_, slot: string, name: string) =>
    serialized(slot, () => fs.promises.rm(filePath(slot, name), { force: true })),
  );
  ipcMain.handle("save:deleteSlot", (_, slot: string) =>
    serialized(slot, () => fs.promises.rm(slotPath(slot), { recursive: true, force: true })),
  );
}

function serialized<T>(slot: string, run: () => Promise<T>): Promise<T> {
  const previous = slotLocks.get(slot) ?? Promise.resolve();
  const next = previous.then(run, run);
  slotLocks.set(slot, next);
  next.finally(() => {
    if (slotLocks.get(slot) === next) slotLocks.delete(slot);
  });
  return next;
}

// next to the game's exe (in dev the project); a folder that can't be written falls back to the user's data
function saveLocation(): SaveLocation {
  if (location) return location;
  const own = app.isPackaged
    ? path.join(path.dirname(app.getPath("exe")), SAVES.folder)
    : path.join(app.getAppPath(), SAVES.devFolder);
  if (isWritable(own)) location = { folder: own, fallback: false };
  else {
    const fallback = path.join(app.getPath("userData"), SAVES.folder);
    fs.mkdirSync(fallback, { recursive: true });
    location = { folder: fallback, fallback: true };
  }
  return location;
}

function isWritable(folder: string) {
  try {
    fs.mkdirSync(folder, { recursive: true });
    const probe = path.join(folder, SAVES.probe);
    fs.writeFileSync(probe, "");
    fs.rmSync(probe);
    return true;
  } catch {
    return false;
  }
}

// names only, never paths: nothing outside the saves' folder is read or written
function slotPath(slot: string) {
  const safe = path.basename(slot);
  if (safe !== slot || safe.length === 0 || safe === "." || safe === "..") throw new Error(`Bad save slot: ${slot}`);
  return path.join(saveLocation().folder, safe);
}

function filePath(slot: string, name: string) {
  const safe = path.basename(name);
  if (safe !== name || !safe.endsWith(SAVES.extension)) throw new Error(`Bad save file: ${name}`);
  return path.join(slotPath(slot), safe);
}

async function newSlot(seed: number) {
  const base = `${stamp(new Date())}-${seed}`;
  const folder = saveLocation().folder;
  let name = base;
  for (let suffix = 2; await exists(path.join(folder, name)); suffix++) name = `${base}-${suffix}`;
  return name;
}

async function slots(): Promise<SaveSlotInfo[]> {
  const folder = saveLocation().folder;
  const entries = await readDirSafe(folder);
  const result: SaveSlotInfo[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const files = await scanSlot(path.join(folder, entry.name));
    if (files.length === 0) continue;
    const newest = files[0];
    result.push({
      slot: entry.name,
      modified: newest.modified,
      latest: { name: newest.name, kind: newest.kind, modified: newest.modified, head: await head(newest.file) },
    });
  }
  return result.sort((first, second) => second.modified - first.modified);
}

// newest first
async function list(slot: string): Promise<SaveFileInfo[]> {
  const scanned = await scanSlot(slotPath(slot));
  const result: SaveFileInfo[] = [];
  for (const entry of scanned) {
    result.push({ name: entry.name, kind: entry.kind, modified: entry.modified, head: await head(entry.file) });
  }
  return result;
}

async function scanSlot(folder: string): Promise<ScannedSave[]> {
  const names = await readNamesSafe(folder);
  const result: ScannedSave[] = [];
  for (const name of names) {
    if (!name.endsWith(SAVES.extension)) continue;
    const kind = KINDS.find((known) => name.startsWith(`${known}-`));
    if (kind === undefined) continue;
    const file = path.join(folder, name);
    const stat = await statSafe(file);
    if (stat === undefined) continue;
    result.push({ name: name, kind: kind, modified: stat.mtimeMs, file: file });
  }
  return result.sort((first, second) => second.modified - first.modified);
}

async function readDirSafe(folder: string) {
  try {
    return await fs.promises.readdir(folder, { withFileTypes: true });
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
}

async function readNamesSafe(folder: string) {
  try {
    return await fs.promises.readdir(folder);
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
}

async function statSafe(file: string) {
  try {
    return await fs.promises.stat(file);
  } catch (error) {
    if (isNotFound(error)) return undefined;
    throw error;
  }
}

async function exists(target: string) {
  return (await statSafe(target)) !== undefined;
}

function isNotFound(error: unknown) {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function head(file: string) {
  const handle = await fs.promises.open(file, "r");
  try {
    const buffer = Buffer.alloc(SAVES.headBytes);
    const { bytesRead } = await handle.read(buffer, 0, SAVES.headBytes, 0);
    return new Uint8Array(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

// through a temporary file: a crash mid-write leaves the old save whole
async function write(slot: string, kind: SaveKind, bytes: Uint8Array) {
  const folder = slotPath(slot);
  await fs.promises.mkdir(folder, { recursive: true });
  const name = await nameFor(folder, kind);
  const file = filePath(slot, name);
  const temporary = `${file}.${process.pid}-${++tempSeq}.tmp`;
  try {
    await fs.promises.writeFile(temporary, bytes);
    await fs.promises.rename(temporary, file);
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
  return name;
}

async function nameFor(folder: string, kind: SaveKind) {
  const limit = SAVES.rotation[kind];
  if (limit === undefined) {
    const base = `${kind}-${stamp(new Date())}`;
    let name = `${base}${SAVES.extension}`;
    for (let suffix = 2; await exists(path.join(folder, name)); suffix++) name = `${base}-${suffix}${SAVES.extension}`;
    return name;
  }
  let oldest: { name: string; modified: number } | undefined;
  for (let index = 1; index <= limit; index++) {
    const name = `${kind}-${index}${SAVES.extension}`;
    const stat = await statSafe(path.join(folder, name));
    if (stat === undefined) return name;
    if (oldest === undefined || stat.mtimeMs < oldest.modified) oldest = { name: name, modified: stat.mtimeMs };
  }
  return (oldest as { name: string }).name;
}

function stamp(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}
