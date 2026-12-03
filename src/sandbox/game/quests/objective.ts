import type PragmaScene from "@pragma/scene";
import type { Signal } from "@axiom/events";
import type Condition from "../conditions/condition";
import { BlocksID } from "../content/blocks";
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
}

export interface ObjectiveDef {
  readonly label: string;
  create(scene: PragmaScene, onChange: () => void): ObjectiveState;
}

export function conditionObjective(label: string, condition: Condition): ObjectiveDef {
  return {
    label: label,
    create(scene, onChange) {
      const conditions = scene.getSystem(Conditions);
      const stop = conditions.watch(condition, () => onChange());
      return {
        label: label,
        isMet: () => conditions.isMet(condition),
        dispose: stop,
      };
    },
  };
}

export function deliverObjective(resource: ResourcesID, amount: number, label?: string): ObjectiveDef {
  const title = label ?? `Deliver ${formatAmount(resource, amount)} ${RESOURCES[resource].name}`;
  return {
    label: title,
    create(scene, onChange) {
      const store = scene.sharedData.require(CAMP_STORE);
      const events = scene.getSystem(GameEvents);
      const listener = (change: { id: ResourcesID }) => {
        if (change.id === resource) onChange();
      };
      events.resources.changed.connect(listener);
      return {
        label: title,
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
  label: string,
  target: number,
  signalOf: (events: GameEvents) => Signal<T>,
  countOf: (data: T) => number = () => 1,
): ObjectiveDef {
  return {
    label: label,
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
        label: label,
        isMet: () => count >= target,
        progress: () => ({ current: count, target: target }),
        dispose: () => signal.disconnect(listener),
      };
    },
  };
}

export function mineObjective(block: BlocksID, amount: number, label?: string): ObjectiveDef {
  const raw = BlocksID[block] ?? String(block);
  const name = raw.charAt(0).toUpperCase() + raw.slice(1);
  const title = label ?? `Mine ${amount} ${name}`;
  return countObjective(
    title,
    amount,
    (events) => events.terrain.mined,
    (struck) => (struck.type === block ? 1 : 0),
  );
}
