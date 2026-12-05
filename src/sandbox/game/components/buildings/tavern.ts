import PragmaComponent from "@pragma/component";
import type { Signal } from "@axiom/events";
import { assert } from "@axiom/utils";
import AxiomMath from "@axiom/math";
import type Dwarf from "../../actors/dwarf";
import { DwarfRank } from "../../content/dwarfs";
import { MAIN_TRAITS, MainTraitsID } from "../../content/traits";
import { FlowID, formatMissing, ResourcesID } from "../../content/resources";
import Calendar, { type Alarm } from "../../systems/core/calendar";
import { CAMP_STORE } from "../../sceneData";
import type { Stock } from "../common/storage";
import Roster from "../../systems/dwarfs/roster";
import TavernUI from "../../ui/buildings/tavern";
import GameEvents from "../../systems/core/gameEvents";
import { toast } from "../../ui/elements/toast";
import Drinker from "../dwarfs/drinker";
import Traits from "../dwarfs/traits";
import type { SaveIn, SaveOut, SavedProps } from "../../save/saveFile";

export interface TavernSignals {
  arrived: Signal<Dwarf[]>;
}

export const TAVERN = {
  applications: 10,
  perDay: 2,
  // the first crew, the same every game
  startApplications: Array(6).fill(MainTraitsID.intern) as MainTraitsID[],
  arrivalHour: 12,
};

export default class Tavern extends PragmaComponent {
  public readonly applications: Dwarf[] = [];
  private readonly expiresAt = new Map<Dwarf, number>();
  private alarm: Alarm | undefined;
  private arrivals = 0;
  declare private events: GameEvents;
  declare private roster: Roster;
  declare private store: Stock;
  declare private calendar: Calendar;
  declare private window: TavernUI;
  private saved: SaveIn | undefined;

  constructor(internal: InternalPCProps, props: SavedProps = {}) {
    super(internal);
    this.saved = props.saved;
  }

  awake(): void {
    this.roster = this.scene.getSystem(Roster);
    this.calendar = this.scene.getSystem(Calendar);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.events = this.scene.getSystem(GameEvents);
    this.onActorEvent("open", () => this.open());
    this.window = new TavernUI({
      applications: () => this.applications,
      limit: TAVERN.applications,
      perDay: TAVERN.perDay,
      arrivalHour: TAVERN.arrivalHour,
      hireCost: (dwarf) => this.hireCost(dwarf),
      lacking: (cost) => this.store.missing(cost),
      dailyWage: (dwarf) => this.drinker(dwarf).dailyWage,
      expiresIn: (dwarf) => this.expiresIn(dwarf),
      hire: (dwarf) => this.hire(dwarf),
      dismiss: (dwarf) => this.dismiss(dwarf),
    });
    // here, not in start: whoever looks once the tavern is alive finds them; the intro holds the
    // clock, so theirs don't run out before it ends
    if (this.saved) {
      this.load(this.saved);
      this.saved = undefined;
    } else {
      for (const main of TAVERN.startApplications) this.apply(this.roster.create(main, DwarfRank.worker));
    }
    this.connect(this.events.calendar.hourStarted, () => this.expire());
  }

  start(): void {
    this.alarm = this.calendar.alarm({ hour: TAVERN.arrivalHour, everyDays: 1 }, () => this.arrive());
  }

  update(): void {
    this.window.update();
  }

  destroy(): void {
    this.alarm?.cancel();
    this.alarm = undefined;
    this.window.close();
  }

  public save(out: SaveOut) {
    out.u32(this.arrivals);
    out.list(this.applications, (dwarf) => {
      out.nested((inner) => dwarf.save(inner));
      out.f64(this.expiresAt.get(dwarf) as number);
    });
  }

  private load(saved: SaveIn) {
    this.arrivals = saved.u32();
    saved.readEach(() => {
      const dwarf = this.roster.loadDwarf(saved.nested());
      this.applications.push(dwarf);
      this.expiresAt.set(dwarf, saved.f64());
    });
  }

  public open() {
    this.window.open();
  }

  public get isOpen() {
    return this.window.isOpen;
  }

  public get uiWindow() {
    return this.window.uiWindow;
  }

  public get startCrew() {
    return TAVERN.startApplications.length;
  }

  public get arrivalsCount() {
    return this.arrivals;
  }

  // hired for the player, the intro skipped; whoever can't be paid for stays
  public hireAll() {
    for (const dwarf of [...this.applications]) this.hire(dwarf);
  }

  public addApplication(main: MainTraitsID) {
    if (this.applications.length >= TAVERN.applications) return;
    this.apply(this.roster.create(main, DwarfRank.worker));
  }

  public hireCost(dwarf: Dwarf) {
    return { [ResourcesID.beer]: MAIN_TRAITS[this.traits(dwarf).main].hireCost };
  }

  private apply(dwarf: Dwarf) {
    const [min, max] = MAIN_TRAITS[this.traits(dwarf).main].applicationHours;
    this.applications.push(dwarf);
    this.expiresAt.set(dwarf, this.calendar.time + AxiomMath.randomInt(min, max));
  }

  // the list's row still reads it for a frame after a hire or a dismissal
  private expiresIn(dwarf: Dwarf) {
    const at = this.expiresAt.get(dwarf);
    if (at === undefined) return undefined;
    return Math.max(0, at - this.calendar.time);
  }

  private expire() {
    const now = this.calendar.time;
    for (const dwarf of [...this.applications]) {
      const at = this.expiresAt.get(dwarf);
      if (at !== undefined && at <= now) this.remove(dwarf);
    }
  }

  // the expired ones leave first, so a full list still lets the new ones in
  private arrive() {
    this.expire();
    this.arrivals++;
    const arrived: Dwarf[] = [];
    for (let index = 0; index < TAVERN.perDay; index++) {
      if (this.applications.length >= TAVERN.applications) break;
      const dwarf = this.roster.createRandom(DwarfRank.worker);
      this.apply(dwarf);
      arrived.push(dwarf);
    }
    if (arrived.length > 0) this.events.tavern.arrived.emit(arrived);
  }

  private hire(dwarf: Dwarf) {
    const cost = this.hireCost(dwarf);
    const lacking = this.store.missing(cost);
    if (lacking.length > 0) {
      toast(`Not enough to hire ${dwarf.name}: ${formatMissing(lacking)} short`, "error");
      return;
    }
    this.store.pay(cost, FlowID.hire, MainTraitsID[this.traits(dwarf).main]); // telemetry: flow reason
    this.remove(dwarf);
    this.roster.enlist(dwarf);
    toast(`${dwarf.name} hired`, "success");
  }

  private dismiss(dwarf: Dwarf) {
    this.remove(dwarf);
  }

  private remove(dwarf: Dwarf) {
    const index = this.applications.indexOf(dwarf);
    assert(index !== -1, `${dwarf.name} has no application in the tavern`);
    this.applications.splice(index, 1);
    this.expiresAt.delete(dwarf);
  }

  private traits(dwarf: Dwarf) {
    const traits = dwarf.getComponent(Traits);
    assert(traits !== undefined, `Dwarf ${dwarf.name} has no Traits`);
    return traits;
  }

  private drinker(dwarf: Dwarf) {
    const drinker = dwarf.getComponent(Drinker);
    assert(drinker !== undefined, `Dwarf ${dwarf.name} has no Drinker`);
    return drinker;
  }
}
