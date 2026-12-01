import PragmaSystem from "@pragma/system";
import { Post } from "@aurora/urp/draw/draw";
import { Camera } from "@engine/camera/camera";
import Time from "@engine/time";
import { MAP_LOOK } from "../../gpu/gameGlobals";
import { WORLD } from "../../sceneData";
import type World from "../../world/world";
import DebrisLayer from "../../vfx/debris";
import EmbersLayer, { type EmberEmitProps } from "../../vfx/embers";
import FlashesLayer from "../../vfx/flashes";
import SparksLayer, { type SparkEmitProps } from "../../vfx/sparks";
import SpotlightLayer from "../../vfx/spotlight";
import BlastsLayer, { BLASTS } from "../../vfx/blasts";
import type { FlashProps, VfxContext, VfxLayer } from "../../vfx/vfx";
import GameEvents from "../core/gameEvents";

export interface BlastVfxProps {
  readonly position: Position2D;
  readonly radius: number;
  readonly color?: RGBA;
  readonly shake?: number;
  readonly screenFlash?: { readonly amount: number; readonly seconds: number };
  readonly light?: { readonly radius: number; readonly intensity: number; readonly seconds: number };
}

export default class Vfx extends PragmaSystem {
  private readonly world: World;
  private readonly tile: number;
  private readonly viewBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private readonly sparks = new SparksLayer();
  private readonly embers = new EmbersLayer();
  private readonly blasts = new BlastsLayer();
  private readonly flashes = new FlashesLayer();
  private readonly spotlightLayer = new SpotlightLayer();
  private readonly layers: VfxLayer[];
  declare private ctx: VfxContext;

  constructor(internal: InternalPSProps) {
    super(internal);
    this.world = this.scene.sharedData.require(WORLD);
    this.tile = this.world.meta.tileInPixels;
    this.layers = [
      new DebrisLayer(),
      this.embers,
      this.sparks,
      this.blasts,
      this.flashes,
      this.spotlightLayer,
    ];
  }

  awake(): void {
    Post.setVignette(MAP_LOOK.post.vignette);
    Post.setColor(MAP_LOOK.post.color);
    Post.setDiffusion(MAP_LOOK.post.diffusion);
    const events = this.scene.getSystem(GameEvents);
    this.ctx = {
      world: this.world,
      tile: this.tile,
      events: events,
      inView: (x, y, width, height, margin) => {
        const box = this.viewBox;
        box.x = x;
        box.y = y;
        box.w = width;
        box.h = height;
        return Camera.isInView(box, margin);
      },
      flash: (props) => this.flashes.add(props),
    };
    for (const layer of this.layers) {
      layer.attach?.(this.ctx, (signal, cb) => this.connect(signal, cb));
    }
  }

  update(): void {
    const delta = Time.getDeltaTime();
    const rawDelta = Time.getRawDeltaTime();
    for (const layer of this.layers) layer.update?.(delta, rawDelta, this.ctx);
  }

  render(): void {
    for (const layer of this.layers) layer.render?.(this.ctx);
  }

  destroy(): void {
    for (const layer of this.layers) layer.clear?.();
  }

  public addLayer(layer: VfxLayer) {
    this.layers.push(layer);
    layer.attach?.(this.ctx, (signal, cb) => this.connect(signal, cb));
  }

  public flash(props: FlashProps) {
    this.flashes.add(props);
  }

  public spark(props: SparkEmitProps) {
    this.sparks.emit(props);
  }

  public ember(props: EmberEmitProps) {
    this.embers.emit(props);
  }

  public blast(props: BlastVfxProps) {
    const color = props.color ?? BLASTS.flashColor;
    this.blasts.add(props.position, props.radius);
    if (props.shake) Camera.shake(props.shake);
    if (props.screenFlash) Post.flash(color, props.screenFlash.seconds, { amount: props.screenFlash.amount });
    if (props.light) {
      this.flashes.add({
        x: props.position.x,
        y: props.position.y,
        radius: props.light.radius,
        intensity: props.light.intensity,
        seconds: props.light.seconds,
        color: color,
      });
    }
  }

  public spotlight(target: Box | undefined) {
    this.spotlightLayer.set(target);
  }
}
