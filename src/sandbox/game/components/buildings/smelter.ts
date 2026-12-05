import PragmaComponent from "@pragma/component";
import { assert } from "@axiom/utils";
import type { Signal } from "@axiom/events";
import { FlowID, formatAmount, RESOURCES, ResourcesID } from "../../content/resources";
import { RECIPE_IDS, RECIPES, recipeCost, RecipeID } from "../../content/smelter";
import { BuildingsID } from "../../content/structures";
import { rollResources } from "../../drops/resources";
import Calendar from "../../systems/core/calendar";
import Transport from "../../systems/mine/transport";
import GameEvents from "../../systems/core/gameEvents";
import { CAMP_STORE } from "../../sceneData";
import { Stock } from "../common/storage";
import SmelterUI from "../../ui/buildings/smelter";
import { toast } from "../../ui/elements/toast";
import type { SaveIn, SaveOut, SavedProps } from "../../save/saveFile";

// coalPerHour: kg of coal the furnace burns per game hour of work
export const SMELTER = { coalPerHour: 6 };

// telemetry: for the session recording
export type SmelterState = "disconnected" | "idle" | "waitingInput" | "waitingFuel" | "working";
export interface SmelterOrdered {
  recipe: RecipeID;
  batches: number;
}
export interface SmelterCancelled {
  recipe: RecipeID;
  batches: number;
  done: number;
}
export interface SmelterSignals {
  ordered: Signal<SmelterOrdered>;
  cancelled: Signal<SmelterCancelled>;
}

export interface SmelterOrder {
  recipe: RecipeID;
  batches: number;
  done: number;
  // of the batch in the works, 0-1
  progress: number;
}

// a batch takes its input into the smelter when it starts and gives its output when it ends; the
// furnace burns coal only while working and pauses mid-batch if coal runs out
export default class Smelter extends PragmaComponent {
  private readonly queue: SmelterOrder[] = [];
  private readonly input = new Stock();
  // kg of coal left burning in the furnace (0-1)
  private fuel = 0;
  private lastTime = 0;
  declare private store: Stock;
  declare private transport: Transport;
  declare private calendar: Calendar;
  declare private window: SmelterUI;
  declare private events: GameEvents; // telemetry: order signal
  private saved: SaveIn | undefined;

  constructor(internal: InternalPCProps, props: SavedProps = {}) {
    super(internal);
    this.saved = props.saved;
  }

  awake(): void {
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.transport = this.scene.getSystem(Transport);
    this.calendar = this.scene.getSystem(Calendar);
    this.events = this.scene.getSystem(GameEvents); // telemetry: order signal
    this.lastTime = this.calendar.time;
    if (this.saved) {
      this.load(this.saved);
      this.saved = undefined;
    }
    this.onActorEvent("open", () => this.open());
    this.window = new SmelterUI({
      recipes: RECIPE_IDS,
      connected: () => this.isConnected,
      fuel: () => this.fuel,
      coalPerHour: () => SMELTER.coalPerHour,
      orders: () => this.queue,
      status: () => this.status,
      missing: (cost) => this.store.missing(cost),
      order: (recipe, batches) => this.order(recipe, batches),
      cancel: (order) => this.cancel(order),
    });
  }

  update(): void {
    const hours = this.calendar.time - this.lastTime;
    this.lastTime = this.calendar.time;
    if (this.isConnected) this.smelt(hours);
    this.window.update();
  }

  destroy(): void {
    this.input.moveAllTo(this.store, FlowID.smelterRefund); // telemetry: flow reason
    this.window.close();
  }

  public save(out: SaveOut) {
    out.list(this.queue, (order) => {
      out.enumId("recipes", order.recipe);
      out.u16(order.batches);
      out.u16(order.done);
      out.f64(order.progress);
    });
    this.input.save(out);
    out.f64(this.fuel);
  }

  private load(saved: SaveIn) {
    saved.readEach(() => {
      const recipe = saved.tryEnumId("recipes");
      const batches = saved.u16();
      const done = saved.u16();
      const progress = saved.f64();
      if (recipe !== undefined) this.queue.push({ recipe: recipe, batches: batches, done: done, progress: progress });
    });
    this.input.load(saved);
    this.fuel = saved.f64();
  }

  public open() {
    this.window.open();
  }

  private get isConnected() {
    return this.transport.isConnected(BuildingsID.smelter);
  }

  private smelt(hours: number) {
    let remaining = hours;
    while (remaining > 0) {
      const order = this.queue[0];
      if (order === undefined) return;
      const recipe = RECIPES[order.recipe];
      if (this.input.isEmpty && !this.takeInput(order)) return;
      const rate = SMELTER.coalPerHour;
      if (rate > 0 && !this.hasFuel()) return;
      const needed = (1 - order.progress) * recipe.hours;
      const fuelTime = rate > 0 ? this.fuel / rate : Infinity;
      const worked = Math.min(remaining, fuelTime, needed);
      remaining -= worked;
      if (rate > 0) {
        this.fuel -= worked * rate;
        if (this.fuel < 1e-6) this.fuel = 0;
      }
      order.progress += worked / recipe.hours;
      if (order.progress < 1 - 1e-6) continue;
      this.input.pay(recipeCost(order.recipe));
      this.store.addAll(rollResources(recipe.output), FlowID.smelterOutput, RecipeID[order.recipe]); // telemetry: flow reason
      order.done++;
      order.progress = 0;
      if (order.done === order.batches) this.queue.shift();
    }
  }

  private hasFuel() {
    if (this.fuel > 0) return true;
    if (!this.store.pay({ [ResourcesID.coal]: 1 }, FlowID.smelterFuel)) return false; // telemetry: flow reason
    this.fuel = 1;
    return true;
  }

  // telemetry: what the furnace is doing, for the session recording
  public get state(): SmelterState {
    if (!this.isConnected) return "disconnected";
    const order = this.queue[0];
    if (order === undefined) return "idle";
    if (this.input.isEmpty && !this.store.canAfford(recipeCost(order.recipe))) return "waitingInput";
    if (SMELTER.coalPerHour > 0 && this.fuel <= 0 && !this.store.canAfford({ [ResourcesID.coal]: 1 })) return "waitingFuel";
    return "working";
  }

  private get status() {
    if (!this.isConnected) return "Disconnected — connect to the shaft";
    const order = this.queue[0];
    if (order === undefined) return "Idle";
    if (this.input.isEmpty) {
      const lacking = this.store.missing(recipeCost(order.recipe));
      return `Waiting for ${lacking.map(([id, amount]) => `${formatAmount(id, amount)} ${RESOURCES[id].name}`).join(", ")}`;
    }
    if (SMELTER.coalPerHour > 0 && this.fuel <= 0 && !this.store.canAfford({ [ResourcesID.coal]: 1 })) {
      return `Waiting for ${RESOURCES[ResourcesID.coal].name}`;
    }
    return `Smelting ${RECIPES[order.recipe].name}`;
  }

  private takeInput(order: SmelterOrder) {
    const cost = recipeCost(order.recipe);
    if (!this.store.pay(cost, FlowID.smelterLoad, RecipeID[order.recipe])) return false; // telemetry: flow reason
    this.input.addAll(cost);
    return true;
  }

  private order(recipe: RecipeID, batches: number) {
    if (!this.isConnected) {
      toast("Smelter is not connected to the network", "error");
      return;
    }
    this.queue.push({ recipe: recipe, batches: batches, done: 0, progress: 0 });
    this.events.smelter.ordered.emit({ recipe: recipe, batches: batches }); // telemetry: order signal
  }

  private cancel(order: SmelterOrder) {
    const index = this.queue.indexOf(order);
    assert(index !== -1, "Cancelling an order not in the smelter's queue");
    if (index === 0) this.input.moveAllTo(this.store, FlowID.smelterRefund); // telemetry: flow reason
    this.queue.splice(index, 1);
    this.events.smelter.cancelled.emit({ recipe: order.recipe, batches: order.batches, done: order.done }); // telemetry: order signal
  }
}
