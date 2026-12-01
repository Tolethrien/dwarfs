import PragmaSystem from "@pragma/system";
import { Camera } from "@engine/camera/camera";
import type { Vcam } from "@engine/camera/vcam";
import InputManager from "@engine/inputManager";
import Time from "@engine/time";
import PilotBarUI from "../../ui/pilotBar";
import Calendar from "../core/calendar";
import GameMode from "../core/gameMode";

export interface Pilotable {
  isActive(): boolean;
  position(): Position2D;
  label(): string;
  setTurn(turn: -1 | 0 | 1): void;
  trigger(): void;
}

const PILOT_MODE = {
  blendIn: 0.15,
  // 0: locked on the probe (AxiomMath.damp treats positive values as a rate in 1/s)
  followSmoothing: 0,
};

export default class PilotMode extends PragmaSystem {
  private pilot: Pilotable | undefined;
  private vcam: Vcam | undefined;
  private savedSpeed = 1;
  private savedPaused = false;
  declare private gameMode: GameMode;
  declare private calendar: Calendar;
  declare private bar: PilotBarUI;

  awake(): void {
    this.gameMode = this.scene.getSystem(GameMode);
    this.calendar = this.scene.getSystem(Calendar);
    this.bar = new PilotBarUI({ trigger: () => this.triggerAndLeave() });
  }

  destroy(): void {
    if (this.pilot) this.cleanup();
  }

  update(): void {
    this.bar.update();
    if (!this.pilot) return;
    if (!this.pilot.isActive()) {
      this.leave();
      return;
    }
    if (InputManager.onActionPressed("pilotTrigger") || InputManager.onActionPressed("pilotCancel")) {
      this.triggerAndLeave();
      return;
    }
    const left = InputManager.onActionHold("pilotLeft") ? 1 : 0;
    const right = InputManager.onActionHold("pilotRight") ? 1 : 0;
    this.pilot.setTurn((right - left) as -1 | 0 | 1);
  }

  public enter(pilot: Pilotable) {
    if (!pilot.isActive()) return false;
    if (this.pilot) this.cleanup();

    this.savedSpeed = Time.getTimeSpeed();
    this.savedPaused = Time.getPaused();
    Time.setPaused(false);
    Time.setTimeSpeed(1);
    this.calendar.restrictClock([1]);

    this.gameMode.set("pilot", () => this.cleanup());
    this.pilot = pilot;
    this.vcam = Camera.claim({ blend: PILOT_MODE.blendIn, release: 0 });
    this.vcam.follow(() => pilot.position(), PILOT_MODE.followSmoothing);
    this.bar.show(() => pilot.label());
    return true;
  }

  public leave() {
    if (this.gameMode.is("pilot")) this.gameMode.set("game");
  }

  private triggerAndLeave() {
    const pilot = this.pilot;
    if (!pilot) return;
    if (pilot.isActive()) pilot.trigger();
    this.leave();
  }

  private cleanup() {
    this.pilot?.setTurn(0);
    this.pilot = undefined;
    if (this.vcam) {
      Camera.setPosition(this.vcam.view.center);
      this.vcam.stopFollow();
      this.vcam.release(0);
      this.vcam = undefined;
    }
    this.bar.hide();
    this.calendar.restrictClock(undefined);
    Time.setTimeSpeed(this.savedSpeed);
    Time.setPaused(this.savedPaused);
  }
}
