import { createSignal } from "solid-js";
import type { BalanceReport, RecordFileInfo, RecordState } from "@/core/debugger/modules/record/report";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { parseSession, type Axis, type Session } from "./metrics";

const SESSIONS = {
  // categorical series slots, see --color-series-* in profiler.css
  colors: 8,
};

const [recordState, setRecordState] = createSignal<RecordState>({ recording: false, file: null, since: null });
const [files, setFiles] = createSignal<RecordFileInfo[]>([]);
const [loaded, setLoaded] = createSignal<Session[]>([]);
const [balance, setBalance] = createSignal<BalanceReport | null>(null);
const [axis, setAxis] = useLocalStorage<Axis>("sessionsAxis", "game");
const [note, setNote] = createSignal("");
const [error, setError] = createSignal<string | null>(null);
// a session keeps its color while selected, so dropping one never repaints the rest
const colorSlots = new Map<string, number>();
const chosen = { balance: null as string | null };

window.API.DEBUG.onRecordState(setRecordState);
window.API.DEBUG.getRecordState().then(setRecordState);
window.API.DEBUG.onRecordFiles(() => refresh());
refresh();

async function refresh() {
  setFiles(await window.API.DEBUG.listRecords());
}

async function toggleSession(name: string) {
  if (loaded().some((session) => session.name === name)) {
    colorSlots.delete(name);
    setLoaded(loaded().filter((session) => session.name !== name));
    return;
  }
  try {
    const session = parseSession(name, await window.API.DEBUG.readRecord(name));
    if (session === null) {
      setError(`${name} has no header`);
      return;
    }
    const used = new Set(colorSlots.values());
    let slot = 0;
    while (used.has(slot) && slot < SESSIONS.colors - 1) slot++;
    colorSlots.set(name, slot);
    setLoaded([...loaded(), session]);
    setError(null);
  } catch (failure) {
    setError(`${name}: ${String(failure)}`);
  }
}

async function toggleBalance(name: string) {
  if (balance() !== null && chosen.balance === name) {
    chosen.balance = null;
    setBalance(null);
    return;
  }
  try {
    setBalance(JSON.parse(await window.API.DEBUG.readRecord(name)) as BalanceReport);
    chosen.balance = name;
    setError(null);
  } catch (failure) {
    setError(`${name}: ${String(failure)}`);
  }
}

export function seriesColor(slot: number) {
  return `var(--color-series-${(slot % SESSIONS.colors) + 1})`;
}

export const sessionsStore = {
  recordState,
  files,
  sessions: loaded,
  // the first selected: panels that show one session at a time show this one
  primary: () => loaded()[0] as Session | undefined,
  balance,
  balanceName: () => (balance() === null ? null : chosen.balance),
  axis,
  setAxis,
  note,
  setNote,
  error,
  refresh,
  toggleSession,
  toggleBalance,
  isSelected: (name: string) => loaded().some((session) => session.name === name),
  colorOf: (session: Session) => seriesColor(colorSlots.get(session.name) ?? 0),
  start: (text = note()) => window.API.DEBUG.startRecording(text),
  stop: () => window.API.DEBUG.stopRecording(),
};
