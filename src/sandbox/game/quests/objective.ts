import type PragmaScene from "@pragma/scene";
import type { Signal } from "@axiom/events";
import type Condition from "../conditions/condition";
import { BlocksID } from "../content/blocks";
import { t } from "../content/locales";
import { FlowID, formatAmount, RESOURCES, type ResourcesID } from "../content/resources";
import { CAMP_STORE } from "../sceneData";
import Conditions from "../systems/core/conditions";
import GameEvents from "../systems/core/gameEvents";

export interface ObjectiveProgress {
  readonly current: number;
  readonly target: number;
  readonly text?: string;
}

export interface ObjectiveState {
  readonly label: string;
  readonly consumes?: boolean;
  isMet(): boolean;
  progress?(): ObjectiveProgress;
  consume?(): boolean;
  dispose?(): void;
  // what it counted itself, for the save; the rest reads the game anew
  save?(): number;
  restore?(value: number): void;
}

export interface ObjectiveDef {
  readonly label: string;
  create(scene: PragmaScene, onChange: () => void): ObjectiveState;
}

type LabelSource = string | (() => string);

function readLabel(label: LabelSource) {
  return typeof label === "function" ? label() : label;
}

export function conditionObjective(label: LabelSource, condition: Condition): ObjectiveDef {
  return {
    get label() {
      return readLabel(label);
    },
    create(scene, onChange) {
      const conditions = scene.getSystem(Conditions);
      const stop = conditions.watch(condition, () => onChange());
      return {
        get label() {
          return readLabel(label);
        },
        isMet: () => conditions.isMet(condition),
        dispose: stop,
      };
    },
  };
}

export function deliverObjective(resource: ResourcesID, amount: number, label?: LabelSource): ObjectiveDef {
  const resolveTitle = () =>
    label !== undefined
      ? readLabel(label)
      : t("quests", "objectives.deliver", { amount: formatAmount(resource, amount), resource: RESOURCES[resource].name });
  return {
    get label() {
      return resolveTitle();
    },
    create(scene, onChange) {
      const store = scene.sharedData.require(CAMP_STORE);
      const events = scene.getSystem(GameEvents);
      const listener = (change: { id: ResourcesID }) => {
        if (change.id === resource) onChange();
      };
      events.resources.changed.connect(listener);
      return {
        get label() {
          return resolveTitle();
        },
        consumes: true,
        isMet: () => store.get(resource) >= amount,
        progress: () => {
          const have = Math.min(store.get(resource), amount);
          return {
            current: have,
            target: amount,
            text: `${formatAmount(resource, have)} / ${formatAmount(resource, amount)}`,
          };
        },
        consume: () => store.pay({ [resource]: amount }, FlowID.questDelivery), // telemetry: flow reason
        dispose: () => events.resources.changed.disconnect(listener),
      };
    },
  };
}

export function countObjective<T>(
  label: LabelSource,
  target: number,
  signalOf: (events: GameEvents) => Signal<T>,
  countOf: (data: T) => number = () => 1,
): ObjectiveDef {
  return {
    get label() {
      return readLabel(label);
    },
    create(scene, onChange) {
      const signal = signalOf(scene.getSystem(GameEvents));
      let count = 0;
      const listener = (data: T) => {
        if (count >= target) return;
        const delta = countOf(data);
        if (delta <= 0) return;
        count = Math.min(target, count + delta);
        onChange();
      };
      signal.connect(listener);
      return {
        get label() {
          return readLabel(label);
        },
        isMet: () => count >= target,
        progress: () => ({ current: count, target: target }),
        save: () => count,
        restore: (value) => (count = value),
        dispose: () => signal.disconnect(listener),
      };
    },
  };
}

export function mineObjective(block: BlocksID, amount: number, label?: LabelSource): ObjectiveDef {
  const raw = BlocksID[block] ?? String(block);
  const name = raw.charAt(0).toUpperCase() + raw.slice(1);
  const resolveTitle = () =>
    label !== undefined ? readLabel(label) : t("quests", "objectives.mine", { amount: amount, block: name });
  return countObjective(
    resolveTitle,
    amount,
    (events) => events.terrain.mined,
    (struck) => (struck.type === block ? 1 : 0),
  );
}
