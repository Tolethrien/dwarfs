import Material from "@aurora/material";
import ScreenEffect from "@aurora/urp/effects/screenEffect";
import { Post } from "@aurora/urp/draw/draw";
import type { EffectLayer } from "@aurora/urp/draw/drawTypes";
import barrierShader from "../shaders/magicBarrier.wgsl?raw";
import barrierWarpShader from "../shaders/barrierWarp.wgsl?raw";
import GameGlobals from "./gameGlobals";

export interface BarrierWarpHit {
  readonly x: number;
  readonly y: number;
  readonly progress: number;
  readonly entry: boolean;
}

export interface BarrierWarpState {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly state: number;
  readonly hit?: BarrierWarpHit;
}

export default class MagicBarrierMaterial {
  declare public static material: Material<"time" | "dissolve" | "pulse" | "edges">;
  declare public static warp: ScreenEffect<"cx" | "cy" | "radius" | "state">;
  private static readonly warps = new Map<symbol, EffectLayer>();

  public static register() {
    this.material = Material.create({
      name: "magicBarrier",
      fragment: GameGlobals.shader + barrierShader,
      gui: false,
      params: { time: 0, dissolve: 0, pulse: 0, edges: 0 },
    });
    this.warp = ScreenEffect.create({
      name: "barrierWarp",
      fragment: GameGlobals.shader + barrierWarpShader,
      params: { cx: 0, cy: 0, radius: 0, state: 0 },
    });
  }

  public static setWarp(id: symbol, warp: BarrierWarpState) {
    this.warps.set(id, {
      effect: this.warp,
      blend: "mix",
      intensity: 1,
      center: warp.hit ? { x: warp.hit.x, y: warp.hit.y } : { x: 0, y: 0 },
      reach: warp.hit ? warp.hit.progress : 0,
      smoothness: warp.hit?.entry ? 1 : 0,
      params: this.warp.pack({
        cx: warp.cx,
        cy: warp.cy,
        radius: warp.radius,
        state: warp.state,
      }),
    });
    this.flushWarps();
  }

  public static removeWarp(id: symbol) {
    if (!this.warps.delete(id)) return;
    this.flushWarps();
  }

  private static flushWarps() {
    Post.setEffects("hdr", [...this.warps.values()]);
  }
}
