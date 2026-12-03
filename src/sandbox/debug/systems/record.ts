import PragmaSystem from "@pragma/system";
import Time from "@engine/time";
import { assert } from "@axiom/utils";
import type { SignalListener } from "@axiom/events";
import { debug } from "@debug";
import type {
  RecordAmounts,
  RecordBalance,
  RecordDwarf,
  RecordEventType,
  RecordFirstHit,
  RecordGoalState,
  RecordTimes,
} from "@/core/debugger/modules/record/report";
import type Dwarf from "../../game/actors/dwarf";
import Station from "../../game/actors/station";
import type Ball from "../../game/components/dwarfs/ball";
import type { Stock } from "../../game/components/common/storage";
import Traits from "../../game/components/dwarfs/traits";
import Effects from "../../game/components/dwarfs/effects";
import Drinker from "../../game/components/dwarfs/drinker";
import Shift from "../../game/components/dwarfs/shift";
import Agh from "../../game/components/buildings/agh";
import Smelter, { SMELTER } from "../../game/components/buildings/smelter";
import { HEADQUARTERS, type ShipmentSettings } from "../../game/components/buildings/headquarters";
import { AGH_UPGRADE_IDS, AGH_UPGRADES, AghUpgradeID } from "../../game/content/agh";
import { BLOCKS, BlocksID } from "../../game/content/blocks";
import { BUILD_CATEGORIES, BUILD_ELEMENTS, BuildElementID } from "../../game/content/build";
import { MARKET_GOODS, buyPrice } from "../../game/content/market";
import { PHASE_IDS, PhaseID } from "../../game/content/phases";
import { FLOWS, FlowID, RESOURCE_IDS, ResourcesID, type ResourceCost } from "../../game/content/resources";
import { RECIPE_IDS, RECIPES, RecipeID } from "../../game/content/smelter";
import { BUILDINGS, BuildingsID } from "../../game/content/structures";
import { MAIN_TRAIT_IDS, MAIN_TRAITS, MainTraitsID } from "../../game/content/traits";
import { SpecialBeerID } from "../../game/content/beers";
import { rollResources, type ResourceDrop } from "../../game/drops/resources";
import { CAMP_STORE, MAP_SEED } from "../../game/sceneData";
import Calendar, { CALENDAR } from "../../game/systems/core/calendar";
import GameEvents from "../../game/systems/core/gameEvents";
import Phases from "../../game/systems/core/phases";
import PlayerStats from "../../game/systems/core/playerStats";
import Roster from "../../game/systems/dwarfs/roster";
import Buildings from "../../game/systems/mine/buildings";
import Stations from "../../game/systems/mine/stations";
import Terrain, { type Hit } from "../../game/systems/world/terrain";
import { isBreakable, zoneBlocks } from "../balance";

export const RECORD = {
  // game hours between samples, a game hour is 40 s
  sampleHours: 0.25,
  // flight seconds after a bounce off a body in which a broken block counts for the body
  afterBody: 2,
  // tiles searched around a launcher for the nearest block
  nearestRange: 80,
  // rolls averaged for the expected yield of a drop
  dropRolls: 200,
  // real seconds the shipment settings must stay put before they are written, one event per change
  shipmentSettle: 1,
  // what each phase's directive asks for, by goal name
  phaseGoals: {
    [PhaseID.phase1]: ["smelter", "agh", "hq2"],
    [PhaseID.phase2]: [],
  } as Record<PhaseID, string[]>,
};

interface Goal {
  name: string;
  // rails and palisades: never done, left out of the open count
  repeatable: boolean;
  unlocked(): boolean;
  cost(): ResourceCost;
  done(): boolean;
}

interface Flight {
  dwarf: Dwarf;
  station: Station | undefined;
  launched: RecordTimes;
  shiftHours: number;
  wage: number;
  origin: Position2D;
  nearestBlock: number | null;
  firstHit: RecordFirstHit | null;
  lastHit: number;
  longestGap: number;
  damaged: number;
  deflected: number;
  mined: RecordAmounts;
  bodyHits: RecordAmounts;
  lastBody: number;
  minedAfterBody: RecordAmounts;
}

interface Payment {
  flow: string;
  what: string | undefined;
  amounts: RecordAmounts;
}

// the game side of a session recording (.plans/nagrywanie-sesji.md): disabled and unhooked
// until a recording starts, so nothing of it runs otherwise
export default class RecordDebug extends PragmaSystem {
  private readonly times = { real: 0, nominal: 0 };
  private readonly counts = { samples: 0, balls: 0, events: 0 };
  private nextSample = 0;
  private readonly hooked: [SignalListener<never>, (data: never) => void][] = [];
  private readonly flights = new Map<Ball, Flight>();
  private flows: Record<string, RecordAmounts> = {};
  private readonly payments = new Map<string, Payment>();
  private stationSeconds: Record<string, RecordAmounts> = {};
  private smelterSeconds: RecordAmounts = {};
  private goals: Goal[] = [];
  private readonly goalStates = new Map<string, RecordGoalState>();
  private goalsDirty = false;
  private readonly clock = { speed: 1, paused: false };
  private shipment: { settings: ShipmentSettings; at: number } | null = null;
  declare private balance: RecordBalance;
  declare private store: Stock;
  declare private events: GameEvents;
  declare private calendar: Calendar;
  declare private gamePhases: Phases;
  declare private playerStats: PlayerStats;
  declare private roster: Roster;
  declare private buildings: Buildings;
  declare private stations: Stations;
  declare private terrain: Terrain;

  awake(): void {
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.events = this.scene.getSystem(GameEvents);
    this.calendar = this.scene.getSystem(Calendar);
    this.gamePhases = this.scene.getSystem(Phases);
    this.playerStats = this.scene.getSystem(PlayerStats);
    this.roster = this.scene.getSystem(Roster);
    this.buildings = this.scene.getSystem(Buildings);
    this.stations = this.scene.getSystem(Stations);
    this.terrain = this.scene.getSystem(Terrain);
    this.setEnabled(false);
    debug.record.connect({ begin: (note) => this.begin(note), end: () => this.end() });
  }

  destroy(): void {
    debug.record.connect(null);
  }

  update(): void {
    const delta = Time.getDeltaTime();
    this.times.real += Time.getUnscaledDeltaTime();
    this.times.nominal += delta;
    this.flushPayments();
    this.flushShipment(false);
    this.watchClock();
    this.trackStations(delta);
    this.trackSmelter(delta);
    if (this.goalsDirty) this.checkGoals();
    if (this.calendar.time < this.nextSample) return;
    this.nextSample = this.calendar.time + RECORD.sampleHours;
    this.sample();
  }

  private begin(note: string) {
    this.times.real = 0;
    this.times.nominal = 0;
    this.counts.samples = 0;
    this.counts.balls = 0;
    this.counts.events = 0;
    this.nextSample = this.calendar.time + RECORD.sampleHours;
    this.clock.speed = Time.getTimeSpeed();
    this.clock.paused = Time.getPaused();
    this.resetAccumulators();
    this.shipment = null;
    this.balance = balanceSnapshot();
    this.goals = this.makeGoals();
    this.goalStates.clear();
    this.hookSignals();
    this.setEnabled(true);
    debug.record.write({
      kind: "header",
      version: 1,
      date: new Date().toISOString(),
      note: note,
      seed: this.scene.sharedData.require(MAP_SEED),
      phase: PhaseID[this.gamePhases.current],
      day: this.calendar.day,
      hour: this.calendar.hour,
      speed: Time.getTimeSpeed(),
      time: this.time(),
      stock: this.stock(),
      mineLevel: this.buildings.mineLevel,
      buildings: this.buildings.builtIds.map((id) => ({ id: BuildingsID[id], name: BUILDINGS[id].name })),
      dwarfs: this.roster.dwarfs.map((dwarf) => this.dwarf(dwarf)),
      plans: [...this.playerStats.planList],
      balance: this.balance,
      zone: zoneBlocks(this.terrain.world, this.gamePhases.current),
    });
    this.checkGoals();
  }

  private end() {
    this.flushPayments();
    this.flushShipment(true);
    for (const [ball, flight] of this.flights) this.writeBall(ball, flight, true);
    this.sample();
    debug.record.write({
      kind: "summary",
      time: this.time(),
      stock: this.stock(),
      samples: this.counts.samples,
      balls: this.counts.balls,
      events: this.counts.events,
    });
    for (const [signal, callback] of this.hooked) this.disconnect(signal, callback);
    this.hooked.length = 0;
    this.flights.clear();
    this.setEnabled(false);
  }

  private resetAccumulators() {
    this.flows = {};
    this.payments.clear();
    this.stationSeconds = {};
    this.smelterSeconds = {};
  }

  private sample() {
    this.counts.samples++;
    this.checkGoals();
    debug.record.write({
      kind: "sample",
      time: this.time(),
      phase: PhaseID[this.gamePhases.current],
      stock: this.stock(),
      flows: this.flows,
      dwarfs: this.roster.counts(),
      zone: zoneBlocks(this.terrain.world, this.gamePhases.current),
      stations: this.stationSeconds,
      smelter: this.smelter() ? this.smelterSeconds : null,
      goalsOpen: this.goals.filter((goal) => !goal.repeatable && this.goalStates.get(goal.name) === "affordable").length,
      phaseGoals: this.phaseGoalsMissing(),
    });
    this.flows = {};
    this.stationSeconds = {};
    this.smelterSeconds = {};
  }

  private event(type: RecordEventType, data: Record<string, unknown> = {}) {
    this.counts.events++;
    debug.record.write({ kind: "event", time: this.time(), type: type, data: data });
  }

  private on<T>(signal: SignalListener<T>, callback: (data: T) => void) {
    this.connect(signal, callback);
    this.hooked.push([signal as SignalListener<never>, callback as (data: never) => void]);
  }

  private hookSignals() {
    const events = this.events;
    this.on(events.resources.changed, (change) => {
      const flow = change.reason === undefined ? "other" : FlowID[change.reason];
      const resource = ResourcesID[change.id];
      this.flows[flow] ??= {};
      this.flows[flow][resource] = (this.flows[flow][resource] ?? 0) + change.delta;
      if (change.reason !== undefined && FLOWS[change.reason].decision) this.pay(flow, change.what, resource, change.delta);
      this.goalsDirty = true;
    });
    this.on(events.balls.launched, (ball) => this.launched(ball));
    this.on(events.balls.landed, (ball) => this.landed(ball));
    this.on(events.balls.bodyHit, (hit) => {
      const flight = this.flights.get(hit.ball);
      if (!flight) return;
      flight.bodyHits[hit.kind] = (flight.bodyHits[hit.kind] ?? 0) + 1;
      flight.lastBody = hit.ball.flightSeconds;
    });
    this.on(events.terrain.damaged, (tile) => {
      if (tile.hit) this.contact(tile.hit, false, tile.type);
    });
    this.on(events.terrain.mined, (tile) => this.contact(tile.hit, true, tile.type));
    this.on(events.terrain.deflected, (tile) => {
      const flight = this.flights.get(tile.hit.by);
      if (flight) flight.deflected++;
    });
    this.on(events.buildings.built, (id) => {
      this.event("built", { building: BuildingsID[id] });
      this.goalsDirty = true;
    });
    this.on(events.buildings.changed, () => (this.goalsDirty = true));
    this.on(events.headquarters.upgraded, (level) => {
      this.event("hqUpgraded", { level: level });
      this.goalsDirty = true;
    });
    this.on(events.headquarters.shipped, (shipment) => this.event("shipped", { stone: shipment.stone, beer: shipment.beer }));
    this.on(events.headquarters.shipmentSet, (settings) => (this.shipment = { settings: settings, at: this.times.real }));
    this.on(events.smelter.ordered, (order) => this.event("smelterOrdered", { recipe: RecipeID[order.recipe], batches: order.batches }));
    this.on(events.smelter.cancelled, (order) =>
      this.event("smelterCancelled", { recipe: RecipeID[order.recipe], batches: order.batches, done: order.done }),
    );
    this.on(events.agh.researched, (research) => {
      this.event("researched", { upgrade: AghUpgradeID[research.id], level: research.level });
      this.goalsDirty = true;
    });
    this.on(events.dwarfs.enlisted, (main) => this.event("enlisted", { class: MainTraitsID[main] }));
    this.on(events.dwarfs.dismissed, (main) => this.event("dismissed", { class: MainTraitsID[main] }));
    this.on(events.tavern.arrived, (dwarfs) => this.event("arrived", { count: dwarfs.length }));
    this.on(events.quests.activated, (id) => this.event("quest", { id: id, state: "activated" }));
    this.on(events.quests.ready, (id) => this.event("quest", { id: id, state: "ready" }));
    this.on(events.quests.completed, (id) => this.event("quest", { id: id, state: "completed" }));
    this.on(events.quests.failed, (id) => this.event("quest", { id: id, state: "failed" }));
    this.on(events.phase.changed, (phase) => {
      this.event("phase", { phase: PhaseID[phase] });
      this.goalsDirty = true;
    });
    this.on(events.player.unlocked, (plan) => {
      this.event("plan", { plan: plan });
      this.goalsDirty = true;
    });
    this.on(events.biomes.discovered, (biome) => this.event("biome", { name: biome.name }));
    this.on(events.shaft.deepened, (depth) => this.event("shaftDeepened", { depth: depth }));
    this.on(events.calendar.dayStarted, (day) => this.event("day", { day: day.day }));
  }

  // one event per decision, though a build pays several resources and a trade two
  private pay(flow: string, what: string | undefined, resource: string, delta: number) {
    const key = `${flow}|${what ?? ""}`;
    let payment = this.payments.get(key);
    if (!payment) {
      payment = { flow: flow, what: what, amounts: {} };
      this.payments.set(key, payment);
    }
    payment.amounts[resource] = (payment.amounts[resource] ?? 0) + delta;
  }

  private flushPayments() {
    for (const payment of this.payments.values())
      this.event("pay", { flow: payment.flow, what: payment.what ?? null, amounts: payment.amounts });
    this.payments.clear();
  }

  private flushShipment(now: boolean) {
    if (this.shipment === null) return;
    if (!now && this.times.real - this.shipment.at < RECORD.shipmentSettle) return;
    const settings = this.shipment.settings;
    this.shipment = null;
    this.event("shipmentSet", { daily: settings.daily, reserve: settings.reserve });
  }

  private watchClock() {
    const speed = Time.getTimeSpeed();
    if (speed !== this.clock.speed) {
      this.clock.speed = speed;
      this.event("speed", { speed: speed });
    }
    const paused = Time.getPaused();
    if (paused !== this.clock.paused) {
      this.clock.paused = paused;
      this.event("pause", { paused: paused });
    }
  }

  private launched(ball: Ball) {
    const dwarf = ball.actor as Dwarf;
    const owner = ball.storage.actor;
    const station = owner instanceof Station ? owner : undefined;
    const origin = owner.transform.getPosition();
    const shift = dwarf.getComponent(Shift);
    const drinker = dwarf.getComponent(Drinker);
    assert(shift !== undefined && drinker !== undefined, `Dwarf ${dwarf.name} lacks a component the recording reads`);
    this.flights.set(ball, {
      dwarf: dwarf,
      station: station,
      launched: this.time(),
      shiftHours: shift.length,
      wage: (drinker.dailyWage * shift.length) / CALENDAR.hoursPerDay,
      origin: { x: origin.x, y: origin.y },
      nearestBlock: this.nearestBlock(origin),
      firstHit: null,
      lastHit: 0,
      longestGap: 0,
      damaged: 0,
      deflected: 0,
      mined: {},
      bodyHits: {},
      lastBody: -Infinity,
      minedAfterBody: {},
    });
    this.event("shot", { station: station?.name ?? null, class: this.dwarf(dwarf).class });
  }

  private contact(hit: Hit, broke: boolean, type: BlocksID) {
    const flight = this.flights.get(hit.by);
    if (!flight) return;
    const now = hit.by.flightSeconds;
    this.gap(flight, now);
    if (flight.firstHit === null) {
      const tile = this.terrain.tile;
      const tiles = Math.hypot(hit.point.x - flight.origin.x, hit.point.y - flight.origin.y) / tile;
      flight.firstHit = { seconds: now, tiles: tiles };
    }
    if (!broke) {
      flight.damaged++;
      return;
    }
    const block = BlocksID[type];
    flight.mined[block] = (flight.mined[block] ?? 0) + 1;
    if (now - flight.lastBody <= RECORD.afterBody)
      flight.minedAfterBody[block] = (flight.minedAfterBody[block] ?? 0) + 1;
  }

  private gap(flight: Flight, now: number) {
    const gap = now - flight.lastHit;
    flight.longestGap = Math.max(flight.longestGap, gap);
    flight.lastHit = now;
  }

  private landed(ball: Ball) {
    const flight = this.flights.get(ball);
    if (!flight) return;
    this.flights.delete(ball);
    this.writeBall(ball, flight, false);
  }

  private writeBall(ball: Ball, flight: Flight, unfinished: boolean) {
    this.gap(flight, ball.flightSeconds);
    const landed = this.time();
    const dwarf = this.dwarf(flight.dwarf);
    const hours = landed.game - flight.launched.game;
    const drinker = flight.dwarf.getComponent(Drinker);
    this.counts.balls++;
    debug.record.write({
      kind: "ball",
      dwarf: dwarf.name,
      class: dwarf.class,
      rank: dwarf.rank,
      dailyWage: dwarf.wage,
      hours: hours,
      shiftHours: flight.shiftHours,
      wage: flight.wage,
      unfinished: unfinished,
      beer: drinker?.specialBeer === undefined ? null : SpecialBeerID[drinker.specialBeer],
      station: flight.station?.name ?? "",
      launcher: stationKind(flight.station),
      launched: flight.launched,
      landed: landed,
      flight: ball.flightSeconds,
      nearestBlock: flight.nearestBlock,
      firstHit: flight.firstHit,
      longestGap: flight.longestGap,
      damaged: flight.damaged,
      mined: flight.mined,
      deflected: flight.deflected,
      bodyHits: flight.bodyHits,
      minedAfterBody: flight.minedAfterBody,
    });
  }

  // rings of tiles outwards until no ring can hold a nearer block than the best one found
  private nearestBlock(origin: Position2D): number | null {
    const world = this.terrain.world;
    const center = world.worldToTile(origin);
    let best = Infinity;
    for (let ring = 0; ring <= RECORD.nearestRange && ring < best; ring++) {
      for (let dy = -ring; dy <= ring; dy++)
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const gx = center.x + dx;
          const gy = center.y + dy;
          if (!world.inside(gx, gy) || !isBreakable(world.getType(gx, gy))) continue;
          best = Math.min(best, Math.hypot(dx, dy));
        }
    }
    return best === Infinity ? null : best;
  }

  private trackStations(delta: number) {
    for (const station of this.stations.stations) {
      const state = this.stationState(station);
      this.stationSeconds[station.name] ??= {};
      const seconds = this.stationSeconds[station.name];
      seconds[state] = (seconds[state] ?? 0) + delta;
    }
  }

  private stationState(station: Station) {
    const states = this.roster.assignedTo(station).map((dwarf) => this.roster.stateOf(dwarf));
    if (states.includes("working")) return "flying";
    if (states.includes("waiting")) return "queued";
    if (states.includes("travelling")) return "incoming";
    const free = this.roster.inTavern()[0];
    if (free === undefined) return "idleNoDwarf";
    const traits = free.getComponent(Traits);
    assert(traits !== undefined, `Dwarf ${free.name} has no Traits`);
    const problem = this.stations.orderProblem(traits.main, this.stations.selectedHours, station);
    if (problem === "notConnected" || problem === "noTavern") return "idleNotConnected";
    return "idle";
  }

  // a building put up this frame has not woken yet, its components cannot be read
  private smelter() {
    const actor = this.buildings.actorOf(BuildingsID.smelter);
    return actor?.getAlive() ? actor.getComponent(Smelter) : undefined;
  }

  private trackSmelter(delta: number) {
    const smelter = this.smelter();
    if (!smelter) return;
    const state = smelter.state;
    this.smelterSeconds[state] = (this.smelterSeconds[state] ?? 0) + delta;
  }

  private makeGoals(): Goal[] {
    const scene = this.scene;
    const goals: Goal[] = [];
    for (const id of Object.keys(BUILD_ELEMENTS).map(Number) as BuildElementID[]) {
      const element = BUILD_ELEMENTS[id];
      if (Object.keys(element.cost).length === 0) continue;
      const building = buildingOf(id);
      const category = BUILD_CATEGORIES[element.category];
      goals.push({
        name: BuildElementID[id],
        repeatable: building === undefined,
        unlocked: () => (category.requires?.isMet(scene) ?? true) && (element.requires?.isMet(scene) ?? true),
        cost: () => element.cost,
        done: () => building !== undefined && this.buildings.isStanding(building),
      });
    }
    HEADQUARTERS.levels.forEach((data, index) => {
      if (data.cost === undefined) return;
      const level = index + 1;
      const cost = data.cost;
      goals.push({
        name: `hq${level}`,
        repeatable: false,
        unlocked: () =>
          this.buildings.mineLevel === level - 1 && (data.requires ?? []).every((id) => this.buildings.isStanding(id)),
        cost: () => cost,
        done: () => this.buildings.mineLevel >= level,
      });
    });
    for (const id of AGH_UPGRADE_IDS) {
      const upgrade = AGH_UPGRADES[id];
      upgrade.levels.forEach((_, index) => {
        const level = index + 1;
        goals.push({
          name: `agh:${AghUpgradeID[id]}${level}`,
          repeatable: false,
          unlocked: () => {
            const agh = this.agh();
            return agh !== undefined && agh.levelOf(id) === level - 1 && (upgrade.requires?.isMet(scene) ?? true);
          },
          cost: () => upgrade.levels[index].cost,
          done: () => (this.agh()?.levelOf(id) ?? 0) >= level,
        });
      });
    }
    return goals;
  }

  private agh() {
    const actor = this.buildings.actorOf(BuildingsID.agh);
    return actor?.getAlive() ? actor.getComponent(Agh) : undefined;
  }

  private checkGoals() {
    this.goalsDirty = false;
    for (const goal of this.goals) {
      const state = this.goalState(goal);
      if (this.goalStates.get(goal.name) === state) continue;
      this.goalStates.set(goal.name, state);
      this.event("goal", { goal: goal.name, state: state });
    }
  }

  private goalState(goal: Goal): RecordGoalState {
    if (goal.done()) return "done";
    if (!goal.unlocked()) return "locked";
    return this.store.canAfford(goal.cost()) ? "affordable" : "unlocked";
  }

  private phaseGoalsMissing() {
    const missing: Record<string, RecordAmounts> = {};
    for (const name of RECORD.phaseGoals[this.gamePhases.current]) {
      const goal = this.goals.find((candidate) => candidate.name === name);
      assert(goal !== undefined, `Phase goal ${name} is no goal`);
      if (goal.done()) continue;
      const lacking: RecordAmounts = {};
      for (const [id, amount] of this.store.missing(goal.cost())) lacking[ResourcesID[id]] = amount;
      missing[name] = lacking;
    }
    return missing;
  }

  private time(): RecordTimes {
    return { game: this.calendar.time, real: this.times.real, nominal: this.times.nominal };
  }

  private stock(): RecordAmounts {
    const amounts: RecordAmounts = {};
    for (const id of RESOURCE_IDS) amounts[ResourcesID[id]] = this.store.get(id);
    return amounts;
  }

  private dwarf(dwarf: Dwarf): RecordDwarf {
    const traits = dwarf.getComponent(Traits);
    const effects = dwarf.getComponent(Effects);
    assert(traits !== undefined && effects !== undefined, `Dwarf ${dwarf.name} lacks a component the recording reads`);
    return {
      name: dwarf.name,
      class: MainTraitsID[traits.main],
      rank: traits.foreman ? "foreman" : "worker",
      wage: effects.wage,
    };
  }
}

function stationKind(station: Station | undefined) {
  if (station === undefined) return "none";
  if (station.crack) return "crackLauncher";
  if (station.atShaft) return "shaftLauncher";
  return "station";
}

// an element named after a camp building puts that building up
function buildingOf(id: BuildElementID): BuildingsID | undefined {
  return BuildingsID[BuildElementID[id] as keyof typeof BuildingsID];
}

export function amountsOf(cost: ResourceCost | undefined): RecordAmounts {
  const amounts: RecordAmounts = {};
  for (const [id, amount] of Object.entries(cost ?? {})) if (amount) amounts[ResourcesID[Number(id)]] = amount;
  return amounts;
}

function expectedDrop(drop: ResourceDrop): RecordAmounts {
  const total: RecordAmounts = {};
  for (let roll = 0; roll < RECORD.dropRolls; roll++)
    for (const [id, amount] of Object.entries(rollResources(drop)))
      if (amount) total[ResourcesID[Number(id)]] = (total[ResourcesID[Number(id)]] ?? 0) + amount / RECORD.dropRolls;
  return total;
}

// the numbers a session is played on, so sessions on different balance can be compared
export function balanceSnapshot(): RecordBalance {
  const build: RecordBalance["build"] = {};
  for (const id of Object.keys(BUILD_ELEMENTS).map(Number) as BuildElementID[]) {
    const element = BUILD_ELEMENTS[id];
    const building = buildingOf(id);
    build[BuildElementID[id]] = {
      title: element.title,
      cost: amountsOf(element.cost),
      requires: element.requires?.describe() ?? null,
      building: building === undefined ? null : BuildingsID[building],
    };
  }
  const drops: RecordBalance["drops"] = {};
  for (const id of Object.keys(BLOCKS).map(Number) as BlocksID[]) {
    const drop = BLOCKS[id].drops;
    if (drop) drops[BlocksID[id]] = expectedDrop(drop);
  }
  const recipes: RecordBalance["recipes"] = {};
  for (const id of RECIPE_IDS) {
    const recipe = RECIPES[id];
    recipes[RecipeID[id]] = {
      name: recipe.name,
      input: amountsOf(recipe.input),
      output: expectedDrop(recipe.output),
      hours: recipe.hours,
    };
  }
  const market: RecordBalance["market"] = {};
  for (const good of MARKET_GOODS) market[ResourcesID[good.id]] = { pack: good.pack, sell: good.price, buy: buyPrice(good) };
  const phaseGoals: RecordBalance["phaseGoals"] = {};
  for (const phase of PHASE_IDS) phaseGoals[PhaseID[phase]] = RECORD.phaseGoals[phase];
  return {
    hourLength: CALENDAR.hourLength,
    build: build,
    hqLevels: HEADQUARTERS.levels.map((data, index) => ({
      level: index + 1,
      cost: amountsOf(data.cost),
      rewards: amountsOf(data.rewards),
      requires: (data.requires ?? []).map((id) => BuildingsID[id]),
    })),
    subsidy: { beer: HEADQUARTERS.subsidy.beer, hour: HEADQUARTERS.subsidy.hour },
    shipment: {
      stone: HEADQUARTERS.shipment.stone,
      beer: HEADQUARTERS.shipment.beer,
      hour: HEADQUARTERS.shipment.hour,
    },
    hireCosts: Object.fromEntries(
      MAIN_TRAIT_IDS.map((id) => [MainTraitsID[id], { [ResourcesID[ResourcesID.beer]]: MAIN_TRAITS[id].hireCost }]),
    ),
    wages: Object.fromEntries(MAIN_TRAIT_IDS.map((id) => [MainTraitsID[id], MAIN_TRAITS[id].wage])),
    research: Object.fromEntries(
      AGH_UPGRADE_IDS.flatMap((id) =>
        AGH_UPGRADES[id].levels.map((level, index) => [`${AghUpgradeID[id]}${index + 1}`, amountsOf(level.cost)]),
      ),
    ),
    drops: drops,
    recipes: recipes,
    coalPerHour: SMELTER.coalPerHour,
    market: market,
    phaseGoals: phaseGoals,
  };
}
