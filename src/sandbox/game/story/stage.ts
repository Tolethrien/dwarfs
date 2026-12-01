import { Camera } from "@engine/camera/camera";
import type { ClaimOptions, Vcam } from "@engine/camera/vcam";
import type Coroutine from "@engine/coroutines/coroutine";
import type { CoroutineWait } from "@engine/coroutines/coroutine";
import Time from "@engine/time";
import AxiomMath from "@axiom/math";
import Easing from "@axiom/easing";
import IntroDwarf from "../actors/introDwarf";
import IntroProp, { type IntroPropKind } from "../actors/introProp";
import type StoryEvents from "../systems/core/storyEvents";
import { removeSpeech, speech } from "../ui/elements/speech";
import type { UIWorldAnchor } from "../ui/elements/world";
import type { UIWindow } from "../ui/elements/window";
import type { StoryDirective, StoryPopup } from "../ui/story";

const STAGE = {
  speechLift: 70,
  curtain: { close: 0.5, open: 0.6 },
  stagger: { delay: 0.45, speedMin: 0.94, speedMax: 0.99 },
  marchSmoothing: 5,
};

export interface WalkStagger {
  readonly delay: number;
  readonly speedMin: number;
  readonly speedMax: number;
}

export interface WalkOptions {
  readonly vcam?: Vcam;
  readonly cameraY?: number;
  readonly stagger?: WalkStagger;
}

export default class CutsceneStage {
  private vcam: Vcam | undefined;
  private letterboxOpen = false;
  private readonly dwarfs: IntroDwarf[] = [];
  private readonly props: IntroProp[] = [];
  private readonly bubbles: UIWorldAnchor[] = [];

  constructor(private readonly story: StoryEvents) {}

  public get camera() {
    return this.vcam;
  }

  public openLetterbox() {
    if (this.letterboxOpen) return;
    this.letterboxOpen = true;
    this.story.ui.openLetterbox();
  }

  public closeLetterbox() {
    if (!this.letterboxOpen) return;
    this.letterboxOpen = false;
    this.story.ui.closeLetterbox();
  }

  public claimCamera(options: Partial<ClaimOptions> = { blend: 0 }) {
    this.vcam?.release(0);
    this.vcam = Camera.claim(options);
    return this.vcam;
  }

  public releaseCamera(blend = 0) {
    if (this.vcam === undefined) return;
    this.vcam.release(blend);
    this.vcam = undefined;
  }

  public handOver(blend = 0) {
    this.releaseCamera(blend);
    this.closeLetterbox();
  }

  public spawnDwarf(position: Position2D) {
    const dwarf = new IntroDwarf(position);
    this.dwarfs.push(dwarf);
    this.story.scene.spawnActor(dwarf);
    return dwarf;
  }

  public spawnProp(kind: IntroPropKind, position: Position2D, scale = 1) {
    const prop = new IntroProp(kind, position, scale);
    this.props.push(prop);
    this.story.scene.spawnActor(prop);
    return prop;
  }

  public removeProp(prop: IntroProp) {
    this.story.scene.deleteActor(prop);
    const index = this.props.indexOf(prop);
    if (index !== -1) this.props.splice(index, 1);
  }

  public clearDwarfs() {
    for (const dwarf of this.dwarfs) this.story.scene.deleteActor(dwarf);
    this.dwarfs.length = 0;
  }

  public clearProps() {
    for (const prop of this.props) this.story.scene.deleteActor(prop);
    this.props.length = 0;
  }

  public *walk(
    co: Coroutine,
    group: IntroDwarf[],
    targets: number[],
    speed: number,
    options: WalkOptions = {},
  ): Generator<CoroutineWait | void, void, void> {
    const stagger = options.stagger ?? STAGE.stagger;
    const runners = group.map((dwarf, index) => {
      const startX = dwarf.transform.getPosition().x;
      const baseY = dwarf.transform.getPosition().y;
      const ownSpeed = speed * (index === 0 ? 1 : AxiomMath.randomFloat(stagger.speedMin, stagger.speedMax));
      const delay = index === 0 ? 0 : AxiomMath.randomFloat(0.05, stagger.delay);
      const duration = Math.abs(targets[index] - startX) / ownSpeed;
      return { dwarf, startX, baseY, targetX: targets[index], delay, duration };
    });
    const total = Math.max(...runners.map((runner) => runner.delay + runner.duration), 0);
    if (total <= 0) return;
    const vcam = options.vcam;
    const cameraY = options.cameraY ?? vcam?.view.center.y ?? 0;
    if (vcam) vcam.follow(() => ({ x: runners[0].dwarf.transform.getPosition().x, y: cameraY }));
    yield co.tween(total, (progress) => {
      const elapsed = progress * total;
      for (const runner of runners) {
        if (elapsed < runner.delay || runner.duration <= 0) continue;
        const local = Math.min((elapsed - runner.delay) / runner.duration, 1);
        const x = AxiomMath.lerp(runner.startX, runner.targetX, Easing.easeInOutSine(local));
        runner.dwarf.transform.teleport(x, runner.baseY);
      }
    });
    if (vcam) vcam.moveTo({ x: targets[0], y: cameraY }, { duration: 0 });
  }

  public *marchIntoGate(
    co: Coroutine,
    group: IntroDwarf[],
    gateX: number,
    speed: number,
    vcam: Vcam,
    cameraY: number,
    stagger: WalkStagger = STAGE.stagger,
  ): Generator<CoroutineWait | void, void, void> {
    const runners = group.map((dwarf, index) => {
      const startX = dwarf.transform.getPosition().x;
      const baseY = dwarf.transform.getPosition().y;
      const ownSpeed = speed * (index === 0 ? 1 : AxiomMath.randomFloat(stagger.speedMin, stagger.speedMax));
      const delay = index === 0 ? 0 : AxiomMath.randomFloat(0.05, stagger.delay);
      const duration = Math.abs(gateX - startX) / ownSpeed;
      return { dwarf, startX, baseY, delay, duration, entered: false };
    });
    const total = Math.max(...runners.map((runner) => runner.delay + runner.duration), 0);
    vcam.follow(
      () => ({ x: runners[0].entered ? gateX : runners[0].dwarf.transform.getPosition().x, y: cameraY }),
      STAGE.marchSmoothing,
    );
    yield co.tween(total, (progress) => {
      const elapsed = progress * total;
      for (const runner of runners) {
        if (runner.entered || elapsed < runner.delay) continue;
        const local = runner.duration <= 0 ? 1 : Math.min((elapsed - runner.delay) / runner.duration, 1);
        runner.dwarf.transform.teleport(AxiomMath.lerp(runner.startX, gateX, Easing.easeInOutSine(local)), runner.baseY);
        if (local >= 1) {
          runner.entered = true;
          runner.dwarf.setVisibility(false);
        }
      }
    });
    vcam.moveTo({ x: gateX, y: cameraY }, { duration: 0 });
  }

  public *enterGate(
    co: Coroutine,
    group: IntroDwarf[],
    gateX: number,
    speed: number,
    gap: number,
  ): Generator<CoroutineWait | void, void, void> {
    const jobs = group.map((dwarf, index) =>
      co.start(function* enterOne(child) {
        if (index > 0) yield child.waitSeconds(index * gap);
        const startX = dwarf.transform.getPosition().x;
        const baseY = dwarf.transform.getPosition().y;
        const duration = Math.abs(gateX - startX) / speed;
        yield child.tween(
          duration,
          (progress) => dwarf.transform.teleport(AxiomMath.lerp(startX, gateX, progress), baseY),
          "easeInOutSine",
        );
        dwarf.setVisibility(false);
      }),
    );
    yield co.all(jobs);
  }

  public *say(
    co: Coroutine,
    speaker: IntroDwarf,
    line: string,
    hold: number,
    lift = STAGE.speechLift,
  ): Generator<CoroutineWait | void, void, void> {
    if (co.isSkipping) return;
    const bubble = speech(() => speaker.transform.getRenderPosition(), line, lift);
    this.bubbles.push(bubble);
    yield co.waitSeconds(hold);
    this.removeBubble(bubble);
  }

  public *sayAt(
    co: Coroutine,
    position: Position2D,
    line: string,
    hold: number,
    lift = STAGE.speechLift,
  ): Generator<CoroutineWait | void, void, void> {
    if (co.isSkipping) return;
    const bubble = speech(() => position, line, lift);
    this.bubbles.push(bubble);
    yield co.waitSeconds(hold);
    this.removeBubble(bubble);
  }

  public *chorus(
    co: Coroutine,
    speakers: IntroDwarf[],
    lines: readonly string[],
    cascade: number,
    hold: number,
    lift = STAGE.speechLift,
  ): Generator<CoroutineWait | void, void, void> {
    const stage = this;
    const chosen = speakers.slice(0, lines.length);
    const jobs = chosen.map((dwarf, index) =>
      co.start(function* delayedLine(child) {
        const delay = index * cascade;
        if (delay > 0) yield child.waitSeconds(delay);
        yield* stage.say(child, dwarf, lines[index], hold, lift);
      }),
    );
    yield co.all(jobs);
  }

  public *titleCard(
    co: Coroutine,
    line: string,
    hold: number,
  ): Generator<CoroutineWait | void, void, void> {
    if (co.isSkipping) return;
    const ui = this.story.ui;
    ui.showTitle(line);
    yield co.waitSeconds(hold);
    ui.hideTitle();
  }

  public *titleCut(
    co: Coroutine,
    line: string,
    hold: number,
    closeSeconds = STAGE.curtain.close,
  ): Generator<CoroutineWait | void, void, void> {
    if (co.isSkipping) return;
    yield this.story.ui.curtain.darken(closeSeconds * 1000);
    yield* this.titleCard(co, line, hold);
  }

  public *offer(
    co: Coroutine,
    label: string,
    delay = 0,
  ): Generator<CoroutineWait | void, void, void> {
    if (!co.isSkipping && delay > 0) yield co.waitSeconds(delay);
    if (!co.isSkipping) yield this.story.ui.offer(label);
    this.story.ui.hide();
  }

  public *popup(
    co: Coroutine,
    content: StoryPopup,
    over?: UIWindow,
  ): Generator<CoroutineWait | void, void, void> {
    if (co.isSkipping) return;
    const paused = Time.getPaused();
    const restore = co.take({ release: () => Time.setPaused(paused) });
    Time.setPaused(true);
    yield this.story.ui.popup(content, over);
    restore.release();
  }

  public *directive(
    co: Coroutine,
    content: StoryDirective,
  ): Generator<CoroutineWait | void, string, void> {
    if (co.isSkipping) return content.defaultName;
    const paused = Time.getPaused();
    const restore = co.take({ release: () => Time.setPaused(paused) });
    Time.setPaused(true);
    const answer = this.story.ui.directive(content);
    yield answer;
    restore.release();
    return answer.value;
  }

  public *glideTo(
    co: Coroutine,
    spot: Position2D,
    zoom: number,
    duration: number,
  ): Generator<CoroutineWait | void, void, void> {
    if (!co.isSkipping) {
      const vcam = co.take(Camera.claim({ blend: 0, release: 0 }));
      yield co.all([
        vcam.moveTo(spot, { duration: duration, easing: "easeInOutSine" }),
        vcam.zoomTo(zoom, { duration: duration, easing: "easeInOutSine" }),
      ]);
      vcam.release(0);
    }
    Camera.setPosition(spot);
    Camera.setZoom(zoom);
    Camera.snap();
  }

  public *waitAtSpeed(
    co: Coroutine,
    speed: number,
    done: () => boolean,
  ): Generator<CoroutineWait | void, void, void> {
    Time.setTimeSpeed(speed);
    try {
      yield co.waitUntil(done, { skippable: true });
    } finally {
      Time.setTimeSpeed(1);
    }
  }

  public release() {
    for (const bubble of this.bubbles) removeSpeech(bubble);
    this.bubbles.length = 0;
    this.clearDwarfs();
    this.clearProps();
    this.handOver(0);
    this.story.ui.hide();
    this.story.ui.curtain.snap(false);
    Time.setTimeSpeed(1);
  }

  private removeBubble(bubble: UIWorldAnchor) {
    removeSpeech(bubble);
    const index = this.bubbles.indexOf(bubble);
    if (index !== -1) this.bubbles.splice(index, 1);
  }
}
