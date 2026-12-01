import type Coroutine from "@engine/coroutines/coroutine";
import type { CoroutineWait } from "@engine/coroutines/coroutine";
import type StoryEvents from "../systems/core/storyEvents";
import GameUI from "../systems/ui/gameUI";
import Vfx from "../systems/world/vfx";
import type { UIHandle } from "../ui/effects";

export interface GuideHighlight {
  readonly tag: string;
  readonly message: string;
  readonly spotlight?: boolean;
  readonly pulse?: boolean;
}

export interface GuideStep {
  when(): boolean;
  hint?: string;
  guides?: readonly GuideHighlight[];
  worldSpotlight?: Box;
  onEnter?(): void;
  once?(co: Coroutine): Generator<CoroutineWait | void, void, void>;
}

export interface GuideOptions {
  done(): boolean;
  steps: readonly GuideStep[];
}

export function* guideUntil(
  co: Coroutine,
  story: StoryEvents,
  options: GuideOptions,
): Generator<CoroutineWait | void, void, void> {
  const ui = story.ui;
  const gameUI = story.scene.getSystem(GameUI);
  const vfx = story.scene.getSystem(Vfx);
  const ranOnce = new Set<number>();
  let activeHandles: UIHandle[] = [];
  let spotlightOwned = false;

  const clearVisuals = () => {
    for (const handle of activeHandles) handle.release();
    activeHandles = [];
    if (spotlightOwned) {
      vfx.spotlight(undefined);
      spotlightOwned = false;
    }
  };

  const activeIndex = () => options.steps.findIndex((step) => step.when());

  try {
    while (!co.isSkipping && !options.done()) {
      const index = activeIndex();
      if (index === -1) {
        clearVisuals();
        ui.hint(undefined);
        yield;
        continue;
      }

      const step = options.steps[index];
      if (step.once !== undefined && !ranOnce.has(index)) {
        clearVisuals();
        ui.hint(undefined);
        ranOnce.add(index);
        yield* step.once(co);
        continue;
      }

      step.onEnter?.();
      ui.hint(step.hint);

      if (step.guides !== undefined) {
        for (const item of step.guides) {
          activeHandles.push(
            gameUI.guide(item.tag, item.message, { spotlight: item.spotlight, pulse: item.pulse }),
          );
        }
      }

      if (step.worldSpotlight !== undefined) {
        vfx.spotlight(step.worldSpotlight);
        spotlightOwned = true;
      } else if (spotlightOwned) {
        vfx.spotlight(undefined);
        spotlightOwned = false;
      }

      yield co.waitUntil(() => options.done() || activeIndex() !== index, { skippable: true });

      clearVisuals();
    }
  } finally {
    clearVisuals();
    ui.hint(undefined);
  }
}
