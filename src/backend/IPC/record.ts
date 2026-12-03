import { app, ipcMain } from "electron";
import fs from "fs";
import path from "path";
import { sendToGame, sendToProfiler } from "../windows/profiler";
import type {
  BalanceReport,
  RecordFileInfo,
  RecordLine,
  RecordMessage,
  RecordState,
} from "../../core/debugger/modules/record/report";

const RECORD = {
  folder: ".MisaRecords",
  balancePrefix: "balance-",
};

const current = {
  stream: null as fs.WriteStream | null,
  file: null as string | null,
  since: null as number | null,
};

// the game owns the recording: the profiler's buttons only ask it to start or stop,
// the game opens, fills and closes the file
export function registerRecordIPC() {
  ipcMain.on("debug:recordStart", (_, note: string) => sendToGame("debug:recordStart", note));
  ipcMain.on("debug:recordStop", () => sendToGame("debug:recordStop"));
  ipcMain.on("debug:record", (_, message: RecordMessage) => {
    if (message.type === "open") open();
    else if (message.type === "line") write(message.line);
    else if (message.type === "balance") saveBalance(message.report);
    else close();
  });
  ipcMain.handle("debug:recordState", () => state());
  ipcMain.handle("debug:recordList", () => list());
  // the name only, never a path: nothing outside the folder is read
  ipcMain.handle("debug:recordRead", (_, name: string) =>
    fs.promises.readFile(path.join(folder(), path.basename(name)), "utf8"),
  );
}

// a reload or a crash takes the game's side with it, so the file is closed here
export function abortRecording(reason: string) {
  if (!current.stream) return;
  write({ kind: "aborted", reason: reason });
  close();
}

function folder() {
  const result = path.join(app.getAppPath(), RECORD.folder);
  fs.mkdirSync(result, { recursive: true });
  return result;
}

function open() {
  close();
  const file = path.join(folder(), `${fileName(new Date())}.jsonl`);
  current.stream = fs.createWriteStream(file, { flags: "a", encoding: "utf8" });
  current.file = file;
  current.since = Date.now();
  sendToProfiler("debug:recordState", state());
}

function write(line: RecordLine) {
  current.stream?.write(`${JSON.stringify(line)}\n`);
}

function close() {
  if (!current.stream) return;
  current.stream.end();
  current.stream = null;
  current.file = null;
  current.since = null;
  sendToProfiler("debug:recordState", state());
  sendToProfiler("debug:recordFiles");
}

function saveBalance(report: BalanceReport) {
  const file = path.join(folder(), `${RECORD.balancePrefix}${fileName(new Date())}.json`);
  fs.writeFileSync(file, JSON.stringify(report), "utf8");
  sendToProfiler("debug:recordFiles");
}

async function list(): Promise<RecordFileInfo[]> {
  const names = await fs.promises.readdir(folder());
  const files: RecordFileInfo[] = [];
  for (const name of names) {
    const isBalance = name.startsWith(RECORD.balancePrefix) && name.endsWith(".json");
    if (!isBalance && !name.endsWith(".jsonl")) continue;
    const stats = await fs.promises.stat(path.join(folder(), name));
    files.push({ name: name, kind: isBalance ? "balance" : "session", size: stats.size, modified: stats.mtimeMs });
  }
  return files.sort((first, second) => second.modified - first.modified);
}

function state(): RecordState {
  return { recording: current.stream !== null, file: current.file, since: current.since };
}

function fileName(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}
