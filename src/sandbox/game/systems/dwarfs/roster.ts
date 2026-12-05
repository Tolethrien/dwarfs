import PragmaSystem from "@pragma/system";
import type { Signal } from "@axiom/events";
import AxiomMath from "@axiom/math";
import { assert } from "@axiom/utils";
import DwarfCardUI from "../../ui/dwarfCard";
import Dwarf from "../../actors/dwarf";
import Morale, { MORALE } from "../../components/dwarfs/morale";
import Outfit from "../../components/dwarfs/outfit";
import Shift from "../../components/dwarfs/shift";
import Drinker from "../../components/dwarfs/drinker";
import Equipment from "../../components/dwarfs/equipment";
import Seniority, { SENIORITY } from "../../components/dwarfs/seniority";
import type { Stock } from "../../components/common/storage";
import Traits from "../../components/dwarfs/traits";
import type Station from "../../actors/station";
import { DwarfRank, getRandomDwarfLook, getRandomDwarfName } from "../../content/dwarfs";
import { MAIN_TRAIT_IDS, MAIN_TRAITS, MainTraitsID, TraitsID } from "../../content/traits";
import { FlowID, formatMissing, ResourcesID } from "../../content/resources";
import { CAMP_STORE } from "../../sceneData";
import { toast } from "../../ui/elements/toast";
import Buffs from "./buffs";
import Workforce from "./workforce";
import GameEvents from "../core/gameEvents";
import PlayerStats from "../core/playerStats";
import Calendar, { type Alarm } from "../core/calendar";
import Ball from "../../components/dwarfs/ball";
import Storage from "../../components/common/storage";
import { savedSection, uuidOf, type SaveIn, type SaveOut } from "../../save/saveFile";

export interface WagesPaid {
  beer: number;
  dwarfs: number;
}

export interface RosterSignals {
  enlisted: Signal<MainTraitsID>;
  dismissed: Signal<MainTraitsID>;
  wagesPaid: Signal<WagesPaid>;
  promoted: Signal<Dwarf>;
}

// firstPayday: the game starts at the payday hour, the crew is paid from the next day on
const ROSTER = { startMiners: 4, paydayHour: 8, firstPayday: 2 };

const DWARF_STATES = ["tavern", "travelling", "waiting", "working", "returning"] as const;
export type DwarfState = (typeof DWARF_STATES)[number];

// mine: everyone out of the tavern, on the way there and back too
export type DwarfGroup = "all" | "mine" | DwarfState[];

interface Whereabouts {
  state: DwarfState;
  station: Station | undefined;
}

export default class Roster extends PragmaSystem {
  public readonly dwarfs: Dwarf[] = [];
  public moraleOn = false;
  private readonly whereabouts = new Map<Dwarf, Whereabouts>();
  declare private card: DwarfCardUI;
  declare private buffs: Buffs;
  declare private workforce: Workforce;
  declare private events: GameEvents;
  declare private playerStats: PlayerStats;
  declare private store: Stock;
  private payday: Alarm | undefined;
  public createInstead: (() => Dwarf) | undefined;
  // a loaded game's crew comes from the save; their stations are made later, by the stations
  private loaded = false;
  private readonly loadedStations = new Map<Dwarf, string>();

  awake(): void {
    this.buffs = this.scene.getSystem(Buffs);
    this.workforce = this.scene.getSystem(Workforce);
    this.playerStats = this.scene.getSystem(PlayerStats);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.card = new DwarfCardUI(
      {
        previous: (dwarf) => this.neighbour(dwarf, -1),
        next: (dwarf) => this.neighbour(dwarf, 1),
        promotion: (dwarf) => this.promotionProblem(dwarf),
        promotionCost: SENIORITY.promotionCost,
        lacking: (cost) => this.store.missing(cost),
        promote: (dwarf) => this.promoteToForeman(dwarf),
      },
      this.workforce,
    );
    this.events = this.scene.getSystem(GameEvents);
    this.connect(this.events.calendar.hourStarted, () => this.hour());
    this.connect(this.events.dwarfs.statsChanged, (changed) => {
      if (changed === "all") this.syncTavernGear();
      this.fitMorale(changed);
    });
    const saved = savedSection(this.scene, "roster");
    if (saved) this.load(saved);
  }

  public save(out: SaveOut) {
    out.bool(this.moraleOn);
    out.list(this.dwarfs, (dwarf) => {
      out.nested((inner) => dwarf.save(inner));
      const whereabouts = this.whereaboutsOf(dwarf);
      out.string(whereabouts.state);
      out.maybe(whereabouts.station, (station) => out.string(uuidOf(station)));
    });
  }

  private load(saved: SaveIn) {
    this.loaded = true;
    this.moraleOn = saved.bool();
    if (this.moraleOn) this.card.showMorale();
    saved.readEach(() => {
      const dwarf = Dwarf.load(saved.nested(), this.dwarfSystems);
      const state = saved.oneOf(DWARF_STATES);
      this.dwarfs.push(dwarf);
      this.whereabouts.set(dwarf, { state: state, station: undefined });
      const stationUuid = saved.maybe(() => saved.string());
      if (stationUuid !== undefined) this.loadedStations.set(dwarf, stationUuid);
    });
  }

  // the stations call it once they are made again: the working ones fly on into their station's storage
  public linkStations(find: (uuid: string) => Station | undefined) {
    for (const [dwarf, uuid] of this.loadedStations) {
      const station = find(uuid);
      assert(station !== undefined, `${dwarf.name} works at a station the save doesn't have`);
      this.whereaboutsOf(dwarf).station = station;
      if (this.stateOf(dwarf) !== "working") continue;
      const ball = dwarf.getComponent(Ball);
      const storage = station.getComponent(Storage);
      assert(ball !== undefined && storage !== undefined, `${dwarf.name} can't fly on at ${station.name}`);
      ball.storage = storage;
      this.scene.spawnActor(dwarf);
    }
    this.loadedStations.clear();
  }

  // a dwarf out of the roster (an application in the tavern)
  public loadDwarf(saved: SaveIn) {
    return Dwarf.load(saved, this.dwarfSystems);
  }

  private get dwarfSystems() {
    return { buffs: this.buffs, workforce: this.workforce, events: this.events };
  }

  start(): void {
    if (!this.loaded)
      for (let index = 0; index < ROSTER.startMiners; index++) this.recruit(MainTraitsID.miner, DwarfRank.worker);
    const calendar = this.scene.getSystem(Calendar);
    this.payday = calendar.alarm({ hour: ROSTER.paydayHour, everyDays: 1 }, () => this.payWages(), {
      from: () => calendar.day >= ROSTER.firstPayday,
    });
  }

  destroy(): void {
    this.payday?.cancel();
    this.payday = undefined;
  }

  public get paydayHour() {
    return ROSTER.paydayHour;
  }

  public get dailyWages() {
    let beer = 0;
    for (const dwarf of this.dwarfs) beer += this.wageOf(dwarf);
    return beer;
  }

  private wageOf(dwarf: Dwarf) {
    const drinker = dwarf.getComponent(Drinker);
    assert(drinker !== undefined, `Dwarf ${dwarf.name} has no Drinker`);
    return drinker.dailyWage;
  }

  // the whole crew, working or not; the beer may go below zero
  private payWages() {
    if (this.dwarfs.length === 0) return;
    let beer = 0;
    for (const dwarf of this.dwarfs) {
      const wage = this.wageOf(dwarf);
      this.store.charge({ [ResourcesID.beer]: wage }, FlowID.wage, MainTraitsID[this.traitsOf(dwarf).main]); // telemetry: flow reason
      beer += wage;
    }
    this.events.dwarfs.wagesPaid.emit({ beer: beer, dwarfs: this.dwarfs.length });
  }

  public promotionProblem(dwarf: Dwarf): string | undefined {
    const traits = this.traitsOf(dwarf);
    if (traits.foreman) return "Already a foreman";
    if (!MAIN_TRAITS[traits.main].canBeForeman) return `${MAIN_TRAITS[traits.main].name}s can't become foremen`;
    const seniority = dwarf.getComponent(Seniority);
    assert(seniority !== undefined, `Dwarf ${dwarf.name} has no Seniority`);
    if (!seniority.isMaxed)
      return `Needs ${SENIORITY.maxLevel * SENIORITY.hoursPerLevel} worked hours (${Math.floor(seniority.workedHours)} so far)`;
    if (this.stateOf(dwarf) !== "tavern") return "Only in the tavern";
    return undefined;
  }

  public promoteToForeman(dwarf: Dwarf) {
    const problem = this.promotionProblem(dwarf);
    if (problem !== undefined) {
      toast(problem, "error");
      return false;
    }
    const lacking = this.store.missing(SENIORITY.promotionCost);
    if (lacking.length > 0) {
      toast(`Not enough to promote ${dwarf.name}: ${formatMissing(lacking)} short`, "error");
      return false;
    }
    this.store.pay(SENIORITY.promotionCost, FlowID.promotion, MainTraitsID[this.traitsOf(dwarf).main]); // telemetry: flow reason
    dwarf.destroyComponent(Outfit);
    dwarf.addComponent(Equipment);
    dwarf.tags.delete(DwarfRank[DwarfRank.worker]);
    dwarf.tags.add(DwarfRank[DwarfRank.foreman]);
    this.traitsOf(dwarf).promote();
    this.events.dwarfs.promoted.emit(dwarf);
    toast(`${dwarf.name} is now a foreman`, "success");
    return true;
  }

  update(): void {
    this.card.update();
  }

  public dwarfsIn(where: DwarfGroup) {
    if (where === "all") return this.dwarfs;
    if (where === "mine") return this.dwarfs.filter((dwarf) => this.stateOf(dwarf) !== "tavern");
    return this.dwarfs.filter((dwarf) => where.includes(this.stateOf(dwarf)));
  }

  public addTraitAll(trait: TraitsID, where: DwarfGroup = "all", hours?: number) {
    for (const dwarf of this.dwarfsIn(where)) this.traitsOf(dwarf).add(trait, hours);
  }

  public removeTraitAll(trait: TraitsID) {
    for (const dwarf of this.dwarfs) this.traitsOf(dwarf).remove(trait);
  }

  private traitsOf(dwarf: Dwarf) {
    const traits = dwarf.getComponent(Traits);
    assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
    return traits;
  }

  private neighbour(dwarf: Dwarf, step: number) {
    const count = this.dwarfs.length;
    const index = this.dwarfs.indexOf(dwarf);
    return this.dwarfs[(index + step + count) % count];
  }

  public recruit(mainTrait: MainTraitsID, rank: DwarfRank) {
    const dwarf = this.create(mainTrait, rank);
    this.enlist(dwarf);
    return dwarf;
  }

  public create(mainTrait: MainTraitsID, rank: DwarfRank) {
    return this.createInstead?.() ?? this.make(mainTrait, rank);
  }

  public make(mainTrait: MainTraitsID, rank: DwarfRank) {
    return new Dwarf({
      ...this.dwarfSystems,
      mainTrait: mainTrait,
      rank: rank,
      look: getRandomDwarfLook(),
      name: getRandomDwarfName(),
    });
  }

  public createRandom(rank: DwarfRank) {
    const recruitable = this.recruitable();
    return this.create(recruitable[AxiomMath.randomArrayIndex(recruitable)], rank);
  }

  public recruitable() {
    return MAIN_TRAIT_IDS.filter((main) => {
      const plan = MAIN_TRAITS[main].plan;
      return plan === undefined || this.playerStats.hasPlan(plan);
    });
  }

  public orderable() {
    return MAIN_TRAIT_IDS.filter((main) => {
      const plan = MAIN_TRAITS[main].plan;
      if (plan === undefined || this.playerStats.hasPlan(plan)) return true;
      return this.dwarfs.some((dwarf) => this.traitsOf(dwarf).main === main);
    });
  }

  public enlist(dwarf: Dwarf) {
    this.dwarfs.push(dwarf);
    this.whereabouts.set(dwarf, { state: "tavern", station: undefined });
    this.equipFromWorkforce(dwarf);
    this.events.dwarfs.enlisted.emit(this.traitsOf(dwarf).main);
  }

  // out of the roster for good; take it out of the mine first
  public dismiss(dwarf: Dwarf) {
    const index = this.dwarfs.indexOf(dwarf);
    assert(index !== -1, `Dwarf ${dwarf.name} is not in the roster`);
    this.dwarfs.splice(index, 1);
    this.whereabouts.delete(dwarf);
    this.events.dwarfs.dismissed.emit(this.traitsOf(dwarf).main);
  }

  public freeWorker(main: MainTraitsID) {
    return this.dwarfs.find((dwarf) => this.isFreeWorker(dwarf, main));
  }

  private isFreeWorker(dwarf: Dwarf, main: MainTraitsID) {
    if (this.stateOf(dwarf) !== "tavern") return false;
    const traits = dwarf.getComponent(Traits);
    assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
    return !traits.foreman && traits.main === main && !traits.has(TraitsID.tired);
  }

  public inTavern() {
    return this.dwarfs.filter((dwarf) => this.stateOf(dwarf) === "tavern");
  }

  public freeCount(main: MainTraitsID) {
    return this.dwarfs.filter((dwarf) => this.isFreeWorker(dwarf, main)).length;
  }

  public assignedTo(station: Station) {
    return this.dwarfs.filter((dwarf) => this.stationOf(dwarf) === station);
  }

  public stateOf(dwarf: Dwarf) {
    return this.whereaboutsOf(dwarf).state;
  }

  public stationOf(dwarf: Dwarf) {
    return this.whereaboutsOf(dwarf).station;
  }

  public send(dwarf: Dwarf, station: Station) {
    this.change(dwarf, "tavern", "travelling");
    this.whereaboutsOf(dwarf).station = station;
    const traits = dwarf.getComponent(Traits);
    assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
    if (traits.foreman) return;
    const outfit = dwarf.getComponent(Outfit);
    assert(outfit !== undefined, `Worker ${dwarf.name} has no Outfit`);
    outfit.wear(this.workforce.gearFor(traits.main));
  }

  public arrive(dwarf: Dwarf) {
    this.change(dwarf, "travelling", "waiting");
  }

  public deploy(dwarf: Dwarf) {
    this.change(dwarf, "waiting", "working");
  }

  public leave(dwarf: Dwarf) {
    const whereabouts = this.whereaboutsOf(dwarf);
    assert(
      whereabouts.station !== undefined,
      `Dwarf ${dwarf.name} has to be at a station to leave it, it is ${whereabouts.state}`,
    );
    whereabouts.state = "returning";
    whereabouts.station = undefined;
  }

  public returnHome(dwarf: Dwarf) {
    const whereabouts = this.whereaboutsOf(dwarf);
    whereabouts.state = "tavern";
    whereabouts.station = undefined;
    this.equipFromWorkforce(dwarf);
  }

  private syncTavernGear() {
    for (const dwarf of this.inTavern()) this.equipFromWorkforce(dwarf);
  }

  private equipFromWorkforce(dwarf: Dwarf) {
    const traits = this.traitsOf(dwarf);
    if (traits.foreman) return;
    const outfit = dwarf.getComponent(Outfit);
    assert(outfit !== undefined, `Worker ${dwarf.name} has no Outfit`);
    const next = this.workforce.gearFor(traits.main);
    const current = outfit.worn;
    if (current?.gear === next?.gear && current?.level === next?.level) return;
    outfit.wear(next);
  }

  private change(dwarf: Dwarf, from: DwarfState, to: DwarfState) {
    const whereabouts = this.whereaboutsOf(dwarf);
    assert(
      whereabouts.state === from,
      `Dwarf ${dwarf.name} has to be ${from} to become ${to}, it is ${whereabouts.state}`,
    );
    whereabouts.state = to;
  }

  private whereaboutsOf(dwarf: Dwarf) {
    const whereabouts = this.whereabouts.get(dwarf);
    assert(whereabouts !== undefined, `Dwarf ${dwarf.name} is not in the roster`);
    return whereabouts;
  }

  public counts() {
    const counts: Record<DwarfState, number> = { tavern: 0, travelling: 0, waiting: 0, working: 0, returning: 0 };
    for (const whereabouts of this.whereabouts.values()) counts[whereabouts.state]++;
    return counts;
  }

  public get tiredCount() {
    let tired = 0;
    for (const dwarf of this.dwarfs) if (this.traitsOf(dwarf).has(TraitsID.tired)) tired++;
    return tired;
  }

  // every dwarf starts full, the ones working too; it moves from the next full hour
  public beginMorale() {
    this.moraleOn = true;
    this.card.showMorale();
    for (const dwarf of this.dwarfs) this.setMorale(dwarf, MORALE.start);
  }

  public moraleOf(dwarf: Dwarf) {
    const morale = dwarf.getComponent(Morale);
    assert(morale !== undefined, `Dwarf ${dwarf.name} has no Morale`);
    return morale;
  }

  public setMorale(dwarf: Dwarf, value: number) {
    const morale = this.moraleOf(dwarf);
    morale.set(value);
    this.checkQuit(dwarf, morale.value);
  }

  public changeMorale(dwarf: Dwarf, points: number) {
    const morale = this.moraleOf(dwarf);
    morale.change(points);
    this.checkQuit(dwarf, morale.value);
  }

  public giveMorale(dwarf: Dwarf, points: number) {
    const morale = this.moraleOf(dwarf);
    morale.give(points);
    this.checkQuit(dwarf, morale.value);
  }

  public setMoraleAll(value: number, where: DwarfGroup = "all") {
    for (const dwarf of this.dwarfsIn(where)) this.setMorale(dwarf, value);
  }

  public changeMoraleAll(points: number, where: DwarfGroup = "all") {
    for (const dwarf of this.dwarfsIn(where)) this.changeMorale(dwarf, points);
  }

  public giveMoraleAll(points: number, where: DwarfGroup = "all") {
    for (const dwarf of this.dwarfsIn(where)) this.giveMorale(dwarf, points);
  }

  private hour() {
    for (const dwarf of this.dwarfs) {
      this.traitsOf(dwarf).hourPassed();
      if (!this.moraleOn) continue;
      const state = this.stateOf(dwarf);
      if (state === "working") this.changeMorale(dwarf, MORALE.work);
      else if (state === "tavern") this.changeMorale(dwarf, MORALE.tavern);
    }
  }

  private fitMorale(changed: Dwarf | "all") {
    if (!this.moraleOn) return;
    const dwarfs = changed === "all" ? this.dwarfs : [changed];
    for (const dwarf of dwarfs) {
      if (!this.dwarfs.includes(dwarf)) continue;
      const morale = this.moraleOf(dwarf);
      if (morale.fit()) this.checkQuit(dwarf, morale.value);
    }
  }

  private checkQuit(dwarf: Dwarf, value: number) {
    if (value > 0 || this.stateOf(dwarf) !== "working") return;
    const shift = dwarf.getComponent(Shift);
    assert(shift !== undefined, `Dwarf ${dwarf.name} has no Shift`);
    this.events.inbox.push.emit({
      kind: "warning",
      title: `${dwarf.name} quit the shift`,
      body: "Morale fell to 0 — returning to the tavern.",
    });
    shift.cutShort();
  }

  public showCard(dwarf: Dwarf, back?: () => void) {
    this.card.open(dwarf, back);
  }

  public spawnRandom(count: number, foreman: boolean) {
    const rank = foreman ? DwarfRank.foreman : DwarfRank.worker;
    for (let index = 0; index < count; index++) this.enlist(this.createRandom(rank));
  }
}
