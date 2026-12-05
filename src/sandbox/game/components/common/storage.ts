import PragmaComponent from "@pragma/component";
import type { Signal } from "@axiom/events";
import { debug } from "@debug";
import { formatAmount, RESOURCES, ResourcesID, type FlowID, type ResourceCost } from "../../content/resources";
import { CAMP_STORE } from "../../sceneData";
import GameEvents from "../../systems/core/gameEvents";
import type { SaveIn, SaveOut } from "../../save/saveFile";

// start: what the camp's store begins with, none of the rest;
// precision: amounts and costs are kept to a tenth, so float noise (23.9999 L) never blocks a payment
export const STORAGE = {
  precision: 10,
  start: {
    [ResourcesID.beer]: 35,
    [ResourcesID.stone]: 170,
    [ResourcesID.wood]: 50,
  } as ResourceCost,
};

export interface ResourceChange {
  id: ResourcesID;
  amount: number;
  delta: number;
  // telemetry: why it changed and what of, for the session recording's flows
  reason?: FlowID;
  what?: string;
}

export interface ResourcesSignals {
  changed: Signal<ResourceChange>;
}

export class Stock {
  public onChange: ((change: ResourceChange) => void) | undefined;
  private readonly amounts = new Map<ResourcesID, number>();

  constructor(start: ResourceCost = {}) {
    for (const [id, amount] of entriesOf(start)) this.amounts.set(id, amount);
  }

  public get(id: ResourcesID) {
    return this.amounts.get(id) ?? 0;
  }

  // telemetry: reason and what in add, addAll, pay, charge, moveAllTo and change only feed the session recording
  public add(id: ResourcesID, amount: number, reason?: FlowID, what?: string) {
    this.change(id, amount, reason, what);
  }

  public addAll(load: ResourceCost, reason?: FlowID, what?: string) {
    for (const [id, amount] of entriesOf(load)) this.change(id, amount, reason, what);
  }

  public canAfford(cost: ResourceCost) {
    return this.missing(cost).length === 0;
  }

  public missing(cost: ResourceCost) {
    const lacking: [ResourcesID, number][] = [];
    for (const [id, amount] of entriesOf(cost)) {
      const have = this.get(id);
      if (have < amount) lacking.push([id, amount - have]);
    }
    return lacking;
  }

  public pay(cost: ResourceCost, reason?: FlowID, what?: string) {
    if (!this.canAfford(cost)) return false;
    for (const [id, amount] of entriesOf(cost)) this.change(id, -amount, reason, what);
    return true;
  }

  // may go below zero, unlike pay: only the daily wages, nothing is bought on credit
  public charge(cost: ResourceCost, reason?: FlowID, what?: string) {
    for (const [id, amount] of entriesOf(cost)) this.change(id, -amount, reason, what, true);
  }

  public get isEmpty() {
    for (const amount of this.amounts.values()) if (amount > 0) return false;
    return true;
  }

  public get contents(): ResourceCost {
    return Object.fromEntries([...this.amounts].filter(([, amount]) => amount > 0));
  }

  public moveAllTo(other: Stock, reason?: FlowID) {
    const load = this.contents;
    for (const [id, amount] of entriesOf(load)) this.change(id, -amount, reason);
    other.addAll(load, reason);
  }

  // every amount, below zero too (the beer after the wages)
  public save(out: SaveOut) {
    out.map(this.amounts, (id, amount) => {
      out.enumId("resources", id);
      out.f64(amount);
    });
  }

  // silent: it comes before anyone listens
  public load(saved: SaveIn) {
    this.amounts.clear();
    saved.readEach(() => {
      const id = saved.tryEnumId("resources");
      const amount = saved.f64();
      if (id !== undefined) this.amounts.set(id, amount);
    });
  }

  public get text() {
    const entries = entriesOf(this.contents);
    if (entries.length === 0) return "empty";
    return entries.map(([id, amount]) => `${formatAmount(id, amount)} ${RESOURCES[id].name}`).join(", ");
  }

  private change(id: ResourcesID, delta: number, reason?: FlowID, what?: string, belowZero = false) {
    if (delta === 0) return;
    const amount = rounded(this.get(id) + delta);
    if (amount < 0 && !belowZero) {
      debug.log.error(`${RESOURCES[id].name} would go below zero: ${formatAmount(id, amount)}`);
      return;
    }
    this.amounts.set(id, amount);
    this.onChange?.({ id: id, amount: amount, delta: delta, reason: reason, what: what });
  }
}

interface StorageProps {
  camp?: boolean;
}

// a store of resources on an actor; the camp's own announces its changes, any other hands what it
// still holds to the camp's when its actor is gone
export default class Storage extends PragmaComponent {
  public stock: Stock;
  private readonly camp: boolean;
  declare private campStore: Stock;

  constructor(internal: InternalPCProps, props: StorageProps = {}) {
    super(internal);
    this.camp = props.camp ?? false;
    this.stock = new Stock();
  }

  awake(): void {
    this.campStore = this.scene.sharedData.require(CAMP_STORE);
    if (!this.camp) return;
    this.stock = this.campStore;
    const events = this.scene.getSystem(GameEvents);
    this.stock.onChange = (change) => events.resources.changed.emit(change);
  }

  destroy(): void {
    if (!this.camp) this.stock.moveAllTo(this.campStore);
  }
}

// Object.entries gives enum numbers as strings
function entriesOf(cost: ResourceCost) {
  return Object.entries(cost)
    .map(([id, amount]) => [Number(id) as ResourcesID, rounded(amount ?? 0)] as const)
    .filter(([, amount]) => amount > 0);
}

function rounded(amount: number) {
  return Math.round(amount * STORAGE.precision) / STORAGE.precision;
}
