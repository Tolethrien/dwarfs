import PragmaComponent from "@pragma/component";
import { assert } from "@axiom/utils";
import type { Signal } from "@axiom/events";
import GameEvents from "../../systems/core/gameEvents";
import Phases from "../../systems/core/phases";
import { PhaseID } from "../../content/phases";
import { FlowID, formatAmount, ResourcesID, type ResourceCost } from "../../content/resources";
import { BUILDINGS, BuildingsID, STRUCTURES } from "../../content/structures";
import { CAMP_BUILDINGS } from "../../sceneData";
import type Buildings from "../../systems/mine/buildings";
import Storage, { type ResourceChange } from "../common/storage";
import ResourcesHud from "../../ui/hud/resources";
import StorageUI from "../../ui/storage";
import PlayerStats from "../../systems/core/playerStats";
import Roster from "../../systems/dwarfs/roster";
import Calendar, { type Alarm } from "../../systems/core/calendar";
import HeadquartersUI from "../../ui/buildings/headquarters";
import { toast } from "../../ui/elements/toast";

// cost: to reach the level, from level 2 on
// shaft: tiles the shaft may go below its first segment
export interface HeadquartersLevel {
  cost?: ResourceCost;
  requires?: readonly BuildingsID[];
  rewards?: ResourceCost;
  shaft: number;
}

export interface StoneShipment {
  stone: number;
  beer: number;
}

// telemetry: the shipment settings changed, for the session recording
export interface ShipmentSettings {
  daily: number;
  reserve: number;
}

export interface HeadquartersSignals {
  upgraded: Signal<number>;
  shipped: Signal<StoneShipment>;
  shipmentSet: Signal<ShipmentSettings>; // telemetry: shipment settings
}

// levels: from level 1 on; subsidy: the Party's daily beer during Phase 1, until Phase 2 begins;
// bailout: in Phase 1 the Party tops the beer up to this when the wages took it to zero or below
export const HEADQUARTERS = {
  levels: [
    { shaft: 0 },
    {
      cost: { [ResourcesID.ironBars]: 10, [ResourcesID.concrete]: 50 },
      requires: [BuildingsID.smelter, BuildingsID.agh],
      rewards: { [ResourcesID.magicBarrier]: 2 },
      shaft: 90,
    },
  ] as HeadquartersLevel[],
  subsidy: { hour: 12, beer: 10 },
  shipment: { hour: 20, stone: 20, beer: 1, step: 1 },
  bailout: { beer: 10 },
};

// the deepest row the shaft may reach at a level; no headquarters, no deeper than the first segment
export function shaftLimitAt(level: number) {
  const data = HEADQUARTERS.levels[level - 1];
  return STRUCTURES.shaft.startDepth + (data?.shaft ?? 0);
}

// its level is the mine's development: what can be built at all, how deep the shaft goes
export default class Headquarters extends PragmaComponent {
  public level = 1;
  public readonly shipment = { daily: 0, reserve: 0 };
  declare private hud: ResourcesHud;
  declare private storageUI: StorageUI;
  declare private buildings: Buildings;
  declare private events: GameEvents;
  declare private gamePhases: Phases;
  declare private window: HeadquartersUI;
  declare private subsidy: Alarm;
  declare private shipping: Alarm;

  awake(): void {
    this.hud = new ResourcesHud((id) => this.store.get(id), () => this.storageUI.toggle());
    this.storageUI = new StorageUI({
      amountOf: (id) => this.store.get(id),
      pinnedCount: () => this.hud.pinned.length,
      maxPins: this.hud.maxPins,
      isPinned: (id) => this.hud.isPinned(id),
      togglePin: (id) => this.hud.togglePin(id),
    });
    this.buildings = this.scene.sharedData.require(CAMP_BUILDINGS);
    this.events = this.scene.getSystem(GameEvents);
    const autoPin = new Set<ResourcesID>([ResourcesID.stone, ResourcesID.coal, ResourcesID.ironOre]);
    for (const id of this.hud.pinned) autoPin.delete(id);
    if (autoPin.size > 0) {
      const onResource = (change: ResourceChange) => {
        if (change.delta <= 0 || !autoPin.delete(change.id)) return;
        this.hud.pin(change.id);
        if (autoPin.size === 0) this.disconnect(this.events.resources.changed, onResource);
      };
      this.connect(this.events.resources.changed, onResource);
    }
    this.onActorEvent("open", () => this.open());
    const subsidy = HEADQUARTERS.subsidy;
    const shipment = HEADQUARTERS.shipment;
    const calendar = this.scene.getSystem(Calendar);
    const phases = this.scene.getSystem(Phases);
    this.gamePhases = phases;
    this.connect(this.events.dwarfs.wagesPaid, () => this.bailOut());
    this.subsidy = calendar.alarm(
      { hour: subsidy.hour, everyDays: 1 },
      () => this.store.add(ResourcesID.beer, subsidy.beer, FlowID.subsidy), // telemetry: flow reason
      { from: () => this.actor.getVisibility(), until: () => phases.isAtLeast(PhaseID.phase2) },
    );
    this.shipping = calendar.alarm(
      { hour: shipment.hour, everyDays: 1 },
      () => this.ship(),
      { from: () => this.actor.getVisibility() },
    );
    const playerStats = this.scene.getSystem(PlayerStats);
    const roster = this.scene.getSystem(Roster);
    this.window = new HeadquartersUI({
      paydayHour: roster.paydayHour,
      crew: () => roster.dwarfs.length,
      dailyWages: () => roster.dailyWages,
      beer: () => this.store.get(ResourcesID.beer),
      director: () => playerStats.name,
      setDirector: (name) => {
        const trimmed = name.trim();
        if (trimmed.length > 0) playerStats.name = trimmed;
      },
      level: () => this.level,
      next: () => HEADQUARTERS.levels[this.level],
      shaftLimit: (level) => shaftLimitAt(level),
      hasBuilding: (id) => this.buildings.isStanding(id),
      missing: (cost) => this.store.missing(cost),
      upgrade: () => this.upgrade(),
      shipmentHour: shipment.hour,
      shipmentStone: shipment.stone,
      shipmentBeer: shipment.beer,
      shipDaily: () => this.shipment.daily,
      shipReserve: () => this.shipment.reserve,
      shippable: () => this.shippable(),
      changeShipDaily: (step) => this.changeShipDaily(step),
      changeShipReserve: (step) => this.changeShipReserve(step),
    });
  }

  update(): void {
    this.hud.update();
    this.storageUI.update();
    this.window.update();
  }

  destroy(): void {
    this.subsidy.cancel();
    this.shipping.cancel();
    this.storageUI.close();
    this.window.close();
  }

  private get store() {
    const storage = this.getSibling(Storage);
    assert(storage !== undefined, `Headquarters needs Storage on actor: ${this.actor.ID.description}`);
    return storage.stock;
  }

  public open() {
    this.window.open();
  }

  public shippable() {
    const available = Math.max(0, Math.floor(this.store.get(ResourcesID.stone)) - this.shipment.reserve);
    return Math.min(this.shipment.daily, available);
  }

  private changeShipDaily(step: number) {
    this.shipment.daily = Math.max(0, this.shipment.daily + step * HEADQUARTERS.shipment.step);
    this.events.headquarters.shipmentSet.emit({ ...this.shipment }); // telemetry: shipment settings
  }

  private changeShipReserve(step: number) {
    this.shipment.reserve = Math.max(0, this.shipment.reserve + step * HEADQUARTERS.shipment.step);
    this.events.headquarters.shipmentSet.emit({ ...this.shipment }); // telemetry: shipment settings
  }

  private ship() {
    const stone = this.shippable();
    if (stone <= 0) return;
    const beer = (stone * HEADQUARTERS.shipment.beer) / HEADQUARTERS.shipment.stone;
    if (!this.store.pay({ [ResourcesID.stone]: stone }, FlowID.stoneShipment)) return; // telemetry: flow reason
    this.store.add(ResourcesID.beer, beer, FlowID.stoneShipment); // telemetry: flow reason
    toast(
      `Shipped ${formatAmount(ResourcesID.stone, stone)} stone for ${formatAmount(ResourcesID.beer, beer)} beer`,
      "success",
    );
    this.events.headquarters.shipped.emit({ stone: stone, beer: beer });
  }

  private bailOut() {
    if (this.gamePhases.isAtLeast(PhaseID.phase2)) return;
    const beer = this.store.get(ResourcesID.beer);
    if (beer > 0) return;
    const topUp = HEADQUARTERS.bailout.beer - beer;
    this.store.add(ResourcesID.beer, topUp, FlowID.bailout); // telemetry: flow reason
    this.events.inbox.push.emit({
      kind: "important",
      title: `The Party covers your wages: ${formatAmount(ResourcesID.beer, topUp)} beer`,
      body: "The morning wages emptied the cellar. The Central Committee sends a barrel this time — the outpost is expected to stand on its own once Phase 2 begins.",
    });
  }

  private upgrade() {
    const next = HEADQUARTERS.levels[this.level];
    if (next?.cost === undefined) return;
    const missingBuildings = (next.requires ?? []).filter((id) => !this.buildings.isStanding(id));
    if (missingBuildings.length > 0) {
      toast(`Requires: ${missingBuildings.map((id) => BUILDINGS[id].name).join(", ")}`, "error");
      return;
    }
    if (!this.store.pay(next.cost, FlowID.hqUpgrade)) { // telemetry: flow reason
      toast("Not enough resources", "error");
      return;
    }
    if (next.rewards) this.store.addAll(next.rewards, FlowID.hqReward); // telemetry: flow reason
    this.level++;
    toast(`The mine is level ${this.level} now`, "success");
    this.window.close();
    this.events.headquarters.upgraded.emit(this.level);
  }
}
