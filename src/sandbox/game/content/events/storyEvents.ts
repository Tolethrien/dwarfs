import type Coroutine from "@engine/coroutines/coroutine";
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
import { CAMP_STORE } from "../../sceneData";
import { QuestID } from "../quests";
import { FlowID, ResourcesID } from "../resources";
import { BuildingsID } from "../structures";
import { MORALE } from "../../components/dwarfs/morale";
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
        title: "You've got iron ore!",
        lines: [
          "Ore can be smelted into iron bars.",
          "Build a smelter in the empty cave by the shaft and smelt it there.",
        ],
      });
    },
  },
  [StoryEventID.tavernTutorial]: {
    when: tavernArrivals(1),
    *play(co, story) {
      yield* story.popup(co, {
        title: "New applications!",
        lines: [
          "New recruits have left their applications in the tavern.",
          "Open the tavern and check the Applications tab.",
        ],
      });
    },
  },
  [StoryEventID.tradeUnion]: {
    when: hqLevel(2),
    after: 48,
    *play(co, story) {
      yield* story.popup(co, {
        title: "The dwarfs have formed a trade union!",
        lines: [
          "Over beer in the tavern, the miners have founded the first trade union in the history of the mountain. A pick-shaped banner already hangs above the bar.",
          "From today they demand sensible working hours, a full tankard after every shift and the right to grumble at the director. They will strike if pushed too far.",
          `Every dwarf now has morale, from ${MORALE.min} to ${MORALE.max}. Each hour of a shift, counted from the shot, takes ${-MORALE.work}; each hour in the tavern gives back ${MORALE.tavern}.`,
          `Below ${MORALE.tiredBelow} a dwarf becomes Tired and can't be called to work until its morale is back to ${MORALE.restedAt}. At 0 it drops its pick and goes home in the middle of the shift.`,
          "You can see a dwarf's morale on its card.",
        ],
      });
      story.startMorale();
    },
  },
  [StoryEventID.questsTutorial]: {
    when: questActive(QuestID.phase1Camp),
    *play(co, story) {
      yield* story.popup(co, {
        title: "New Directive!",
        lines: [
          "The Central Committee has issued your first main objective: Establish the Camp.",
          "Open the Quests journal (or press [J]) to read the full brief and rewards, then pin it to your HUD to track your progress as you build.",
        ],
      });
      Time.setPaused(true);
      const quests = story.scene.getSystem(Quests);
      const gameUI = story.scene.getSystem(GameUI);
      yield* guideUntil(co, story, {
        done: () => quests.isPinned(QuestID.phase1Camp) || !quests.isActive(QuestID.phase1Camp),
        steps: [
          {
            when: () => !gameUI.isOpen("quests"),
            guides: [{ tag: "panel:quests", message: "Open Quests [J]" }],
          },
          {
            when: () => true,
            guides: [{ tag: "quests:pin", message: "Pin this quest to your HUD" }],
          },
        ],
      });
    },
  },
  [StoryEventID.palisadePlans]: {
    at: randomInDay(2),
    *play(co, story) {
      yield* story.popup(co, {
        title: "Blueprints from the Party: Wooden Palisade",
        lines: [
          "The Central Committee has forwarded engineering plans for wooden palisades.",
          "Place them in the mine to deflect and steer flying dwarfs toward chosen veins or keep your camp tidy. Right-click while placing to rotate.",
          "You'll find the Palisade under Other in Build Mode [Tab].",
        ],
      });
      story.scene.getSystem(PlayerStats).unlock("palisade");
    },
  },
  [StoryEventID.shaftLeftovers]: {
    at: { day: 2, hour: 9 },
    *play(co, story) {
      yield* story.popup(co, {
        title: "Leftovers from Shaft Drilling!",
        lines: [
          "While clearing the bottom of the shaft, the crew found a crate left behind by the drilling team: 1 Flare and 1 spare Driller.",
          "Launch the Flare from a station to light up the fog of war and scout distant veins, or send the Driller straight through solid rock to bore a tunnel (no resources collected).",
          "Open any station and look under Items to try them out!",
        ],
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
        title: "AGH Prototype: Magic Barrier!",
        lines: [
          "The professors at AGH have assembled their first field-test prototype of a Runic Magic Barrier and sent 1 charge down to the mine.",
          "Launch it from a station — pull strength sets flight speed, steer with [A]/[D], and press [Space] (or hit rock) to deploy the dome.",
          "Dwarfs can fly into the barrier from outside, but once inside they bounce off the runic wall until it burns away.",
        ],
      });
      const store = story.scene.sharedData.require(CAMP_STORE);
      store.add(ResourcesID.magicBarrier, 1, FlowID.story); // telemetry: flow reason
    },
  },
};

export function isIntroEnabled() {
  return STORY_EVENTS[StoryEventID.intro].disabled !== true;
}
