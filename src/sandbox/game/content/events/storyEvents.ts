import type Coroutine from "@engine/coroutines/coroutine";
import type PragmaScene from "@pragma/scene";
import type {
  CoroutineTime,
  CoroutineWait,
} from "@engine/coroutines/coroutine";
import Time from "@engine/time";
import type Condition from "../../conditions/condition";
import { hasBuilding } from "../../conditions/hasBuilding";
import { hasResource } from "../../conditions/hasResource";
import { hqLevel } from "../../conditions/hqLevel";
import { questActive } from "../../conditions/questActive";
import { tavernArrivals } from "../../conditions/tavernArrivals";
import { guideUntil } from "../../story/guide";
import type StoryEvents from "../../systems/core/storyEvents";
import { randomInDay, type AlarmWhen } from "../../systems/core/calendar";
import PlayerStats from "../../systems/core/playerStats";
import Quests from "../../systems/core/quests";
import GameUI from "../../systems/ui/gameUI";
import { CAMP_STORE, LOADED_SAVE } from "../../sceneData";
import { QuestID } from "../quests";
import { FlowID, ResourcesID } from "../resources";
import { BuildingsID } from "../structures";
import { MORALE } from "../../components/dwarfs/morale";
import { t, tList } from "../locales";
import { playIntro } from "./intro";

// the ids go to the save, keep them stable
export enum StoryEventID {
  smelterTutorial,
  tavernTutorial,
  tradeUnion,
  intro,
  questsTutorial,
  palisadePlans,
  shaftLeftovers,
  aghBarrierPrototype,
}

export interface StoryEvent {
  // omitted: fires when the game starts (or at its calendar alarm)
  when?: Condition;
  at?: AlarmWhen;
  // game hours from the trigger to the event
  after?: number;
  // real by default, so it goes on while the game stands still
  time?: CoroutineTime;
  // a Skip button while it runs, the script fast-forwards (co.isSkipping)
  skippable?: boolean;
  disabled?: boolean;
  play(
    co: Coroutine,
    story: StoryEvents,
  ): Generator<CoroutineWait | void, void, void>;
}

export const STORY_EVENTS: Record<StoryEventID, StoryEvent> = {
  [StoryEventID.intro]: {
    skippable: true,
    play: playIntro,
  },
  [StoryEventID.smelterTutorial]: {
    when: hasResource(ResourcesID.ironOre, 20),
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "smelterTutorial.title"),
        lines: tList("events", "smelterTutorial.lines"),
      });
    },
  },
  [StoryEventID.tavernTutorial]: {
    when: tavernArrivals(1),
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "tavernTutorial.title"),
        lines: tList("events", "tavernTutorial.lines"),
      });
    },
  },
  [StoryEventID.tradeUnion]: {
    when: hqLevel(2),
    after: 48,
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "guildCollege.title"),
        lines: tList("events", "guildCollege.lines", {
          min: MORALE.min,
          max: MORALE.max,
          work: -MORALE.work,
          tavern: MORALE.tavern,
          tiredBelow: MORALE.tiredBelow,
          restedAt: MORALE.restedAt,
        }),
      });
      story.startMorale();
    },
  },
  [StoryEventID.questsTutorial]: {
    when: questActive(QuestID.phase1Camp),
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "questsTutorial.title"),
        lines: tList("events", "questsTutorial.lines"),
      });
      Time.setPaused(true);
      const quests = story.scene.getSystem(Quests);
      const gameUI = story.scene.getSystem(GameUI);
      yield* guideUntil(co, story, {
        done: () => quests.isPinned(QuestID.phase1Camp) || !quests.isActive(QuestID.phase1Camp),
        steps: [
          {
            when: () => !gameUI.isOpen("quests"),
            guides: [{ tag: "panel:quests", message: t("events", "questsTutorial.openQuests") }],
          },
          {
            when: () => true,
            guides: [{ tag: "quests:pin", message: t("events", "questsTutorial.pinQuest") }],
          },
        ],
      });
    },
  },
  [StoryEventID.palisadePlans]: {
    at: randomInDay(2),
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "palisadePlans.title"),
        lines: tList("events", "palisadePlans.lines"),
      });
      story.scene.getSystem(PlayerStats).unlock("palisade");
    },
  },
  [StoryEventID.shaftLeftovers]: {
    at: { day: 2, hour: 9 },
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "shaftLeftovers.title"),
        lines: tList("events", "shaftLeftovers.lines"),
      });
      const store = story.scene.sharedData.require(CAMP_STORE);
      store.add(ResourcesID.flare, 1, FlowID.story); // telemetry: flow reason
      store.add(ResourcesID.driller, 1, FlowID.story); // telemetry: flow reason
    },
  },
  [StoryEventID.aghBarrierPrototype]: {
    when: hasBuilding(BuildingsID.agh),
    after: 4,
    *play(co, story) {
      yield* story.popup(co, {
        title: t("events", "aghBarrierPrototype.title"),
        lines: tList("events", "aghBarrierPrototype.lines"),
      });
      const store = story.scene.sharedData.require(CAMP_STORE);
      store.add(ResourcesID.magicBarrier, 1, FlowID.story); // telemetry: flow reason
    },
  },
};

export function isIntroEnabled() {
  return STORY_EVENTS[StoryEventID.intro].disabled !== true;
}

// a loaded game is past it: no save is made while it plays
export function introAhead(scene: PragmaScene) {
  return isIntroEnabled() && !scene.sharedData.has(LOADED_SAVE);
}
