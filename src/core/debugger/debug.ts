import { profilerState } from "./profilerState";
import { AuroraDevModule } from "./modules/aurora/aurora";
import { DevPerformance } from "./modules/performance";
import { DevLogger } from "./modules/log/log";
import { CAPTURE, captureErrors } from "./modules/log/capture";
import { DevWatch } from "./modules/watch/watch";
import { DevCommand } from "./modules/command/command";
import { DevTweak } from "./modules/tweak/tweak";
import { CameraDevModule } from "./modules/camera/camera";
import { DevCoroutines } from "./modules/coroutines/coroutines";
import { DevGame } from "./modules/game/game";
import { DevRecord } from "./modules/record/record";
export class Debug {
  // first: the other modules log through it
  public log = new DevLogger({ mirrorToDevtools: CAPTURE.mirrorToDevtools });
  public performance = new DevPerformance();
  public watch = new DevWatch();
  public command = new DevCommand(this.watch, this.log.named("Command"));
  public tweak = new DevTweak(this.command, this.log.named("Tweak"));
  public aurora = new AuroraDevModule(this.log.named("Aurora"), this.tweak, this.command);
  public camera = new CameraDevModule(this.tweak, this.command, this.log.named("Camera"));
  public coroutines = new DevCoroutines();
  public game = new DevGame();
  public record = new DevRecord(this.command, this.log.named("Record"));
  constructor() {
    captureErrors(this.log);
    profilerState.connect();
    console.log("Dev debug active");
    window.openProfiler = () => {
      window.API.DEBUG.openProfiler();
      console.log("profiler activated");
    };
  }
}

export const debug = new Debug();
