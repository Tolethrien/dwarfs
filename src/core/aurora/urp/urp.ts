import { deepMerge } from "@axiom/utils";
import RenderGraph from "../renderGraph";
import WorldView from "../worldView";
import { RenderPreset } from "../preset";
import ScreenPas from "./passes/screenPass";
import WorldPass from "./passes/worldPass";
import GuiPass from "./passes/guiPass";
import LightPass from "./passes/lightPass";
import LightCompositePass from "./passes/lightCompositePass";
import PostPass from "./passes/postPass";
import EffectPass from "./passes/effectPass";
import BloomPass from "./passes/bloomPass";
import DiffusionPass from "./passes/diffusionPass";
import BlurPass from "./passes/blurPass";
import PreviewPass from "./passes/previewPass";
import { BLOOM_DEFAULTS, postDraw } from "./draw/drawPost";
import { lightDraw } from "./draw/drawLight";
import { debug } from "@debug";
import type { AgxLook, BloomProps, ToneMapMode } from "./draw/drawTypes";
import ScreenEffect from "./effects/screenEffect";
export type SortMode = "none" | "y" | "layer" | "y+x" | "y+x+z";
export type SortAnchor = "top" | "center" | "bottom";
export type PixelSnap = "world" | "none";

export interface SortProps {
  sortMode: SortMode;
  sortAnchor: SortAnchor;
  zRange: [number, number];
  step: { x: number; y: number; z: number };
}
export interface ToneMapProps {
  mode: ToneMapMode;
  exposure: number;
  look: AgxLook;
}
// limit: many lights add up to a glare; up to knee the light stays as it is, past it the brightest
// channel bends softly toward max, the color kept; max 0: no limit
export interface LightLimit {
  knee: number;
  max: number;
}
export interface URPProps extends SortProps {
  pixelSnap: PixelSnap;
  toneMapping: ToneMapProps;
  lighting: { enabled: boolean; limit: LightLimit };
  bloom: BloomProps;
}
const BASE_CONFIG: URPProps = {
  sortMode: "none",
  sortAnchor: "center",
  step: { x: 1, y: 1, z: 1 },
  zRange: [0, 255],
  pixelSnap: "world",
  toneMapping: { mode: "none", exposure: 0, look: "none" },
  lighting: { enabled: true, limit: { knee: 0, max: 0 } },
  bloom: { ...BLOOM_DEFAULTS },
};
export default class URP extends RenderPreset<URPProps> {
  readonly name = "URP";

  public static async init(props: DeepPartial<URPProps> = {}) {
    const base = structuredClone(BASE_CONFIG);
    const config = deepMerge(base, props);
    lightDraw.setAmbient({ enabled: config.lighting.enabled });
    lightDraw.setLimit(config.lighting.limit);
    WorldView.setSnap(config.pixelSnap === "world");
    postDraw.setBloom(config.bloom);
    postDraw.setToneMapping(config.toneMapping.mode);
    postDraw.setExposure(config.toneMapping.exposure);
    postDraw.setAgxLook(config.toneMapping.look);
    debug.aurora.mood(postDraw, lightDraw, {
      get: () => ({
        sortMode: config.sortMode,
        sortAnchor: config.sortAnchor,
        step: config.step,
        zRange: config.zRange,
      }),
      apply: (changes) =>
        void URP.init({
          ...config,
          toneMapping: {
            mode: postDraw.getToneMapping,
            exposure: postDraw.getExposure,
            look: postDraw.getAgxLook,
          },
          bloom: { ...postDraw.getBloom },
          lighting: { enabled: lightDraw.getAmbient.enabled, limit: lightDraw.getLimit },
          ...changes,
        }),
      effects: () => ScreenEffect.getAll,
      effect: (name) => ScreenEffect.get(name),
    });
    await RenderGraph.setPreset(new URP(config));
  }

  passes() {
    return [
      new WorldPass(this.config),
      new LightPass(),
      new EffectPass("world"),
      new LightCompositePass(),
      new BloomPass(),
      new DiffusionPass(),
      new BlurPass(),
      new EffectPass("hdr"),
      new PostPass(),
      new EffectPass("screen"),
      new GuiPass(),
      new ScreenPas(),
      new PreviewPass(),
    ];
  }
  info() {
    return {
      "opaque path":
        this.config.sortMode === "none" ? "off (sortMode none)" : "on",
      "tone mapping": postDraw.getToneMapping,
    };
  }
}
