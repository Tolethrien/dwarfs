import type { ICommandModule, ILogHandle, IRecordModule, RecordSource } from "../../interfaces";
import type { BalanceReport, RecordLine } from "./report";

export class DevRecord implements IRecordModule {
  private source: RecordSource | null = null;
  private recording = false;

  constructor(command: ICommandModule, private readonly log: ILogHandle) {
    window.API.DEBUG.onRecordStart((note) => this.start(note));
    window.API.DEBUG.onRecordStop(() => this.stop());
    const root = Object.freeze({
      start: (note?: string) => this.start(note),
      stop: () => this.stop(),
    });
    command.expose("record", () => root, {
      hint: "session recording to .MisaRecords: record.start(note?), record.stop()",
    });
  }

  public get isRecording() {
    return this.recording;
  }

  public connect(source: RecordSource | null) {
    if (source === this.source) return;
    this.stop();
    this.source = source;
  }

  public start(note = "") {
    if (this.recording) return;
    if (!this.source) {
      this.log.warn("nothing to record: no game is running");
      return;
    }
    this.recording = true;
    window.API.DEBUG.sendRecord({ type: "open", note: note });
    this.source.begin(note);
  }

  public stop() {
    if (!this.recording) return;
    this.source?.end();
    this.recording = false;
    window.API.DEBUG.sendRecord({ type: "close" });
  }

  public write(line: RecordLine) {
    if (!this.recording) return;
    window.API.DEBUG.sendRecord({ type: "line", line: line });
  }

  public saveBalance(report: BalanceReport) {
    window.API.DEBUG.sendRecord({ type: "balance", report: report });
  }
}

const noop = () => {};
export const prodRecord: IRecordModule = {
  isRecording: false,
  connect: noop,
  start: noop,
  stop: noop,
  write: noop,
  saveBalance: noop,
};
