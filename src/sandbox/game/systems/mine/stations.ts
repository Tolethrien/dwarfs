import PragmaSystem from "@pragma/system";
import type PragmaActor from "@pragma/actor";
import InputManager from "@engine/inputManager";
import { Camera } from "@engine/camera/camera";
import { assert } from "@axiom/utils";
import AABB from "@axiom/AABB";
import Station, { STATION } from "../../actors/station";
import Flare from "../../actors/flare";
import Driller from "../../actors/driller";
import PilotProbe from "../../actors/pilotProbe";
import MagicBarrier from "../../actors/magicBarrier";
import type Dwarf from "../../actors/dwarf";
import type { Removable } from "../../build/space";
import BuildFootprint from "../../components/structures/buildFootprint";
import Launcher from "../../components/mine/launcher";
import PilotFlight from "../../components/projectiles/pilotFlight";
import Storage, { type Stock } from "../../components/common/storage";
import Drinker from "../../components/dwarfs/drinker";
import Shift from "../../components/dwarfs/shift";
import Travel from "../../components/common/travel";
import { MainTraitsID } from "../../content/traits";
import type { SpecialBeerID } from "../../content/beers";
import { BlocksID } from "../../content/blocks";
import { LAUNCH_ITEM_IDS, LAUNCH_ITEMS, type LaunchItemID } from "../../content/items";
import { FlowID, RESOURCES, ResourcesID, type ResourceCost } from "../../content/resources";
import { BuildingsID, STRUCTURES } from "../../content/structures";
import { CAMP_STORE } from "../../sceneData";
import type { ShaftSide } from "../../world/buildingShape";
import {
  clearShaftLauncher,
  clearStation,
  crackTilesUnder,
  standShaftLauncher,
  standStation,
  stationRailEnds,
} from "../../world/stationShape";
import StationMenuUI from "../../ui/stations/menu";
import { toast } from "../../ui/elements/toast";
import Roster from "../dwarfs/roster";
import Terrain from "../world/terrain";
import Discovery from "../world/discovery";
import Transport, { type RideGoal, type RideOrder, type StationPlace, type Trip } from "./transport";
import Cargo from "../../actors/cargo";
import Haul from "../../components/mine/haul";
import GameEvents from "../core/gameEvents";
import Conditions from "../core/conditions";
import { hasBuilding } from "../../conditions/hasBuilding";
import ShootMode from "./shootMode";
import PilotMode from "./pilotMode";
import { savedSection, uuidOf, type SaveIn, type SaveOut } from "../../save/saveFile";

export type OrderProblem = "noTavern" | "notConnected" | "noFreeDwarf" | "stationFull";

const ORDER_PROBLEMS: Record<OrderProblem, (main: MainTraitsID) => string> = {
  noTavern: () => "Build a tavern first",
  notConnected: () => "No working route from the tavern",
  noFreeDwarf: (main) => `No free ${MainTraitsID[main]}`,
  stationFull: () => "The station is full",
};

const STATIONS = {
  home: [BuildingsID.tavern, BuildingsID.headquarters],
  hasBrewery: hasBuilding(BuildingsID.brewery),
};

const REMOVE_PROBLEMS = {
  atShaft: "The station at the shaft's bottom stays",
  working: "Recall the working ones first",
};

const STATION_KINDS = ["shaft", "station", "crack", "left", "right"] as const;
type StationKind = (typeof STATION_KINDS)[number];

function kindOf(station: Station): StationKind {
  if (station.atShaft) return "shaft";
  if (station.shaftWall !== undefined) return station.shaftWall;
  return station.crack ? "crack" : "station";
}

export default class Stations extends PragmaSystem {
  public readonly stations: Station[] = [];
  // pressed on this station: released on it too, it was a click
  private pressed: Station | undefined;
  private built = 0;
  declare private roster: Roster;
  declare private store: Stock;
  declare private terrain: Terrain;
  declare private discovery: Discovery;
  declare private transport: Transport;
  declare private events: GameEvents;
  declare private conditions: Conditions;
  declare private shootMode: ShootMode;
  declare private pilotMode: PilotMode;
  declare private menu: StationMenuUI;

  awake(): void {
    this.roster = this.scene.getSystem(Roster);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.terrain = this.scene.getSystem(Terrain);
    this.discovery = this.scene.getSystem(Discovery);
    this.transport = this.scene.getSystem(Transport);
    this.events = this.scene.getSystem(GameEvents);
    this.conditions = this.scene.getSystem(Conditions);
    this.shootMode = this.scene.getSystem(ShootMode);
    this.pilotMode = this.scene.getSystem(PilotMode);
    this.connect(this.events.dwarfs.shiftEnded, (dwarf) => this.sendHome(dwarf));
    this.connect(this.events.shaft.deepened, () => {
      if (this.stations.length === 0) this.openShaftStation();
    });
    this.transport.useStations(() =>
      this.stations.map((station) => ({ station: station, place: this.placeOf(station) })),
    );
    this.menu = new StationMenuUI({
      classes: () => this.roster.orderable(),
      freeCount: (main) => this.roster.freeCount(main),
      connected: (station) => this.isConnected(station),
      haul: (station) => {
        const storage = station.getComponent(Storage);
        assert(storage !== undefined, `${station.name} has no Storage`);
        return storage.stock.text;
      },
      order: (main, hours, beer, station) => this.tryOrder(main, hours, beer, station),
      beerOf: (dwarf, station) => this.beerOf(dwarf, station),
      rename: (station, name) => (station.name = name),
      setPriority: (station, priority) => (station.priority = priority),
      assigned: (station) => this.roster.assignedTo(station),
      stateOf: (dwarf) => this.roster.stateOf(dwarf),
      canShoot: (station) => this.launcherOf(station).queue.length > 0,
      shoot: (station) => this.startShooting(station),
      items: (station) => this.launchableItems(station),
      itemCount: (item) => this.store.get(item),
      shootItem: (station, item) => this.startShootingItem(station, item),
      recall: (station, working) => this.recall(station, working),
      inTavern: () => this.roster.inTavern(),
      hasBrewery: () => this.conditions.isMet(STATIONS.hasBrewery),
      sendNow: (dwarf, hours, beer, station) => this.sendNow(dwarf, hours, beer, station),
    });
    const saved = savedSection(this.scene, "stations");
    if (saved) this.load(saved);
    this.transport.loadRides({
      dwarf: (uuid) => this.loadedDwarf(uuid),
      station: (uuid) => {
        const station = this.stations.find((known) => uuidOf(known) === uuid);
        assert(station !== undefined, "A ride goes to a station the save doesn't have");
        return station;
      },
      tryStation: (uuid) => this.stations.find((known) => uuidOf(known) === uuid),
      cargo: (stock) => {
        const cargo = new Cargo();
        this.storageOf(cargo).stock.load(stock);
        return cargo;
      },
      order: (actor, trip, goal, from) => this.loadedOrder(actor, trip, goal, from),
    });
  }

  private loadedDwarf(uuid: string) {
    const dwarf = this.roster.dwarfs.find((member) => uuidOf(member) === uuid);
    assert(dwarf !== undefined, "A dwarf rides, but the save's crew hasn't got it");
    return dwarf;
  }

  // a cargo goes on with the haul of the station it leaves, one already riding with any station's
  private loadedOrder(actor: PragmaActor, trip: Trip, goal: RideGoal, from: Station | undefined): RideOrder {
    if (trip.kind === "toStation") {
      assert(goal.to === "station", "A ride to a station has no station");
      return this.toStationOrder(actor as Dwarf, goal.station, trip.hours, trip.beer);
    }
    if (trip.kind === "home") {
      assert(goal.to === "building", "A ride home has no building");
      return this.homeOrder(actor as Dwarf, goal.leaving, goal.id);
    }
    const station = from ?? this.stations[0];
    const haul = station.getComponent(Haul);
    assert(haul !== undefined, `${station.name} has no Haul`);
    return haul.orderFor(actor as Cargo, trip, goal.to === "building" ? goal.id : undefined);
  }

  start(): void {
    if (this.stations.length === 0 && this.terrain.world.shaftDepth > 0) this.openShaftStation();
  }

  // the craters and bodies are in the saved map; who waits in a sling, by the dwarf's uuid
  public save(out: SaveOut) {
    out.u8(this.menu.selectedHours);
    out.u32(this.built);
    out.list(this.stations, (station) => {
      out.string(uuidOf(station));
      out.string(station.name);
      out.f64(station.priority);
      out.string(kindOf(station));
      if (!station.atShaft) out.point(station.transform.getPosition());
      out.maybe(station.returnCost, (cost) => out.cost(cost));
      out.list(this.launcherOf(station).queue, (waiting) => {
        out.string(uuidOf(waiting.dwarf));
        out.f64(waiting.hours);
        out.maybe(waiting.beer, (beer) => out.enumId("beers", beer));
      });
      this.storageOf(station).stock.save(out);
    });
  }

  private load(saved: SaveIn) {
    this.menu.selectedHours = saved.u8();
    this.built = saved.u32();
    saved.readEach(() => {
      const uuid = saved.string();
      const name = saved.string();
      const priority = saved.f64();
      const kind = saved.oneOf(STATION_KINDS);
      const position = kind === "shaft" ? undefined : saved.point();
      const returnCost = saved.maybe(() => saved.cost());
      const station = new Station({
        uuid: uuid,
        name: name,
        tile: this.terrain.tile,
        position: position,
        shaftWall: kind === "left" || kind === "right" ? kind : undefined,
        crack: kind === "crack",
        returnCost: returnCost,
        removable: (actor) => this.removableFor(actor, returnCost),
      });
      station.priority = priority;
      const launcher = this.launcherOf(station);
      saved.readEach(() => {
        const dwarfUuid = saved.string();
        const dwarf = this.roster.dwarfs.find((member) => uuidOf(member) === dwarfUuid);
        const hours = saved.f64();
        const beer = saved.maybe(() => saved.tryEnumId("beers") as SpecialBeerID | undefined);
        assert(dwarf !== undefined, `A dwarf waits at ${name}, but the save's crew hasn't got it`);
        launcher.enqueue(dwarf, hours, beer);
      });
      this.storageOf(station).stock.load(saved);
      this.stations.push(station);
      this.scene.spawnActor(station);
    });
    this.roster.linkStations((uuid) => this.stations.find((station) => uuidOf(station) === uuid));
  }

  private storageOf(actor: PragmaActor) {
    const storage = actor.getComponent(Storage);
    assert(storage !== undefined, `${actor.ID.description} has no Storage`);
    return storage;
  }

  public openShaftStation() {
    this.built++;
    const station = new Station({
      name: `Station ${this.built}`,
      tile: this.terrain.tile,
      removable: (actor) => this.removableFor(actor),
    });
    this.stations.push(station);
    this.scene.spawnActor(station);
  }

  update(): void {
    this.menu.update();
    this.clickStation();
  }

  public get isMenuOpen() {
    return this.menu.isOpen;
  }

  public closeMenu() {
    this.menu.close();
  }

  public get selectedHours() {
    return this.menu.selectedHours;
  }

  public get waitingCount() {
    let waiting = 0;
    for (const station of this.stations) waiting += this.launcherOf(station).queue.length;
    return waiting;
  }

  public focusStation(station: Station) {
    const box = this.launcherOf(station).tiles;
    const tile = this.terrain.tile;
    Camera.setPosition({ x: (box.x + box.w / 2) * tile, y: (box.y + box.h / 2) * tile });
    this.menu.open(station);
  }

  public isConnected(station: Station) {
    const home = this.dwarfHome();
    return home !== undefined && this.transport.canReach(home, station);
  }

  private dwarfHome() {
    return STATIONS.home.find((id) => this.transport.hasDoor(id));
  }

  private placeOf(station: Station): StationPlace {
    return { body: this.launcherOf(station).tiles, atShaft: station.atShaft, shaftWall: station.shaftWall };
  }

  public get shaftLaunchers() {
    return this.stations.filter((station) => station.shaftWall !== undefined);
  }

  private railEndsOf(station: Station) {
    return stationRailEnds(this.launcherOf(station).tiles);
  }

  public get railAnchors(): Position2D[] {
    return this.stations
      .filter((station) => station.shaftWall === undefined)
      .flatMap((station) => this.railEndsOf(station));
  }

  // it blows its crater around it like the starting one's, so a ball has room to fly out (no
  // resources of it, the structures stay); nobody is sent to it until it's connected
  public build(body: Box, returnCost?: ResourceCost) {
    const crater = STRUCTURES.station.crater;
    const middle = AABB.getCenter(body);
    this.terrain.blast(middle, {
      radius: crater.built,
      power: Infinity,
      edge: 1,
      jag: crater.jag,
    });
    this.discovery.revealCrater(middle, crater.built);
    standStation(this.terrain, body);
    const tile = this.terrain.tile;
    const station = new Station({
      name: `Station ${++this.built}`,
      tile: tile,
      position: {
        x: (body.x + body.w / 2) * tile,
        y: (body.y + body.h / 2) * tile,
      },
      returnCost: returnCost,
      removable: (actor) => this.removableFor(actor, returnCost),
    });
    this.stations.push(station);
    this.scene.spawnActor(station);
  }

  public buildShaftLauncher(body: Box, side: ShaftSide, returnCost?: ResourceCost) {
    const radius = STRUCTURES.shaftLauncher.crater;
    const middle = AABB.getCenter(body);
    this.terrain.blast(middle, {
      radius: radius,
      power: Infinity,
      edge: 1,
      jag: STRUCTURES.station.crater.jag,
    });
    this.discovery.revealCrater(middle, radius);
    standShaftLauncher(this.terrain, body);
    const tile = this.terrain.tile;
    const station = new Station({
      name: `Launcher ${++this.built}`,
      tile: tile,
      position: {
        x: (body.x + body.w / 2) * tile,
        y: (body.y + body.h / 2) * tile,
      },
      shaftWall: side,
      returnCost: returnCost,
      removable: (actor) => this.removableFor(actor, returnCost),
    });
    this.stations.push(station);
    this.scene.spawnActor(station);
  }

  public buildCrackLauncher(body: Box, returnCost?: ResourceCost) {
    const crack = crackTilesUnder(this.terrain.world, body);
    let lowestY = body.y + body.h;
    for (const tile of crack) {
      this.terrain.place(tile.x, tile.y, BlocksID.air);
      lowestY = Math.max(lowestY, tile.y + 1);
    }
    const radius = STRUCTURES.crackLauncher.crater;
    const outlet = { x: body.x + body.w / 2, y: lowestY + 1 };
    this.terrain.blast(outlet, {
      radius: radius,
      power: Infinity,
      edge: 1,
      jag: STRUCTURES.station.crater.jag,
    });
    this.discovery.revealTiles(crack);
    this.discovery.revealCrater(outlet, radius);
    standStation(this.terrain, body);
    const tile = this.terrain.tile;
    const station = new Station({
      name: `Crack launcher ${++this.built}`,
      tile: tile,
      position: {
        x: (body.x + body.w / 2) * tile,
        y: (body.y + body.h / 2) * tile,
      },
      crack: true,
      returnCost: returnCost,
      removable: (actor) => this.removableFor(actor, returnCost),
    });
    this.stations.push(station);
    this.scene.spawnActor(station);
  }

  // for testing: any dwarf from the tavern straight into the station's sling, no ride
  private sendNow(dwarf: Dwarf, hours: number, beer: SpecialBeerID | undefined, station: Station) {
    if (this.roster.stateOf(dwarf) !== "tavern") {
      toast(`${dwarf.name} isn't free in the tavern`, "error");
      return;
    }
    this.roster.send(dwarf, station);
    this.roster.arrive(dwarf);
    this.launcherOf(station).enqueue(dwarf, hours, beer);
  }

  public orderedTo(station: Station) {
    return this.roster.assignedTo(station);
  }

  private removeProblem(station: Station): string | undefined {
    if (station.atShaft) return REMOVE_PROBLEMS.atShaft;
    if (this.roster.assignedTo(station).some((dwarf) => this.roster.stateOf(dwarf) === "working"))
      return REMOVE_PROBLEMS.working;
    return undefined;
  }

  private removableFor(station: Station, returnCost?: ResourceCost): Removable {
    return {
      label: () => station.name,
      canRemove: () => this.removeProblem(station),
      warning: () => {
        const ordered = this.orderedTo(station).length;
        return ordered > 0 ? `${ordered} ordered dwarfs go back to the tavern` : undefined;
      },
      refund: returnCost ? () => returnCost : undefined,
      remove: () => this.remove(station),
    };
  }

  // the ones ordered and waiting go back to the tavern, its tiles open again, the crater and the
  // rails to it stay
  public remove(station: Station) {
    assert(this.removeProblem(station) === undefined, `${station.name} can't be removed now`);
    this.recall(station, false);
    this.transport.releaseStop(station);
    const tiles = this.launcherOf(station).tiles;
    if (station.shaftWall !== undefined) clearShaftLauncher(this.terrain, tiles);
    else clearStation(this.terrain, tiles);
    station.getComponent(BuildFootprint)?.detach();
    this.stations.splice(this.stations.indexOf(station), 1);
    this.scene.deleteActor(station);
  }

  public orderProblem(main: MainTraitsID, hours: number, station: Station): OrderProblem | undefined {
    if (this.dwarfHome() === undefined) return "noTavern";
    if (!this.isConnected(station)) return "notConnected";
    const limit = station.isLauncher ? STATION.launcherLimit : STATION.manualLimit;
    if (this.roster.assignedTo(station).length >= limit) return "stationFull";
    const dwarf = this.roster.freeWorker(main);
    if (!dwarf) return "noFreeDwarf";
    return undefined;
  }

  // ask orderProblem first: it rides from the tavern to the station and waits inside; free, the
  // dwarf lives on its daily wage
  public order(main: MainTraitsID, hours: number, beer: SpecialBeerID | undefined, station: Station) {
    const problem = this.orderProblem(main, hours, station);
    const dwarf = this.roster.freeWorker(main);
    const home = this.dwarfHome();
    assert(
      problem === undefined && dwarf !== undefined && home !== undefined,
      `Order of ${MainTraitsID[main]} to ${station.name} has a problem: ${problem}`,
    );
    this.roster.send(dwarf, station);
    this.transport.send(dwarf, home, this.toStationOrder(dwarf, station, hours, beer));
  }

  private toStationOrder(dwarf: Dwarf, station: Station, hours: number, beer: SpecialBeerID | undefined): RideOrder {
    return {
      goal: { to: "station", station: station },
      trip: { kind: "toStation", hours: hours, beer: beer },
      onArrive: () => {
        this.scene.deleteActor(dwarf);
        this.roster.arrive(dwarf);
        this.launcherOf(station).enqueue(dwarf, hours, beer);
      },
      onCutOff: () => this.cutOff(dwarf),
    };
  }

  private cutOff(dwarf: Dwarf) {
    this.roster.leave(dwarf);
    if (!this.travelOf(dwarf).riding) {
      this.roster.returnHome(dwarf);
      return;
    }
    this.events.inbox.push.emit({
      kind: "warning",
      title: `${dwarf.name} is cut off`,
      body: "No path back on the rails — turning back to the tavern.",
    });
    this.transport.turnBack(dwarf, this.homeOrder(dwarf));
  }

  private homeOrder(dwarf: Dwarf, leaving?: Station, home = this.dwarfHome() ?? BuildingsID.headquarters): RideOrder {
    return {
      goal: { to: "building", id: home, leaving: leaving },
      trip: { kind: "home" },
      onArrive: () => this.arriveHome(dwarf),
      onCutOff: () => this.arriveHome(dwarf),
    };
  }

  private sendHome(dwarf: Dwarf) {
    const station = this.roster.stationOf(dwarf);
    assert(station !== undefined, `Dwarf ${dwarf.name} ended a shift from no station`);
    this.roster.leave(dwarf);
    this.transport.send(dwarf, "here", this.homeOrder(dwarf, station));
  }

  private arriveHome(dwarf: Dwarf) {
    if (dwarf.scene) this.scene.deleteActor(dwarf);
    this.roster.returnHome(dwarf);
  }

  private travelOf(dwarf: Dwarf) {
    const travel = dwarf.getComponent(Travel);
    assert(travel !== undefined, `Dwarf ${dwarf.name} has no Travel`);
    return travel;
  }

  public recall(station: Station, working: boolean) {
    const launcher = this.launcherOf(station);
    for (const dwarf of this.roster.assignedTo(station)) {
      const state = this.roster.stateOf(dwarf);
      if (state === "travelling") {
        this.roster.leave(dwarf);
        if (this.transport.cancel(dwarf)) this.roster.returnHome(dwarf);
        else this.transport.turnBack(dwarf, this.homeOrder(dwarf));
        continue;
      }
      if (state === "waiting") {
        launcher.remove(dwarf);
        this.roster.leave(dwarf);
        // the route is taken while the station still stands, it may be removed right after
        this.transport.send(dwarf, station, this.homeOrder(dwarf));
        continue;
      }
      if (!working) continue;
      const shift = dwarf.getComponent(Shift);
      assert(shift !== undefined, `Dwarf ${dwarf.name} has no Shift`);
      shift.cutShort();
    }
  }

  public tryOrder(main: MainTraitsID, hours: number, beer: SpecialBeerID | undefined, station: Station) {
    const problem = this.orderProblem(main, hours, station);
    if (problem) {
      toast(ORDER_PROBLEMS[problem](main), "error");
      return;
    }
    this.order(main, hours, beer, station);
  }

  private beerOf(dwarf: Dwarf, station: Station) {
    const waiting = this.launcherOf(station).waiting(dwarf);
    if (waiting) return waiting.beer;
    const drinker = dwarf.getComponent(Drinker);
    assert(drinker !== undefined, `Dwarf ${dwarf.name} has no Drinker`);
    return drinker.specialBeer;
  }

  private clickStation() {
    if (InputManager.onActionPressed("select")) this.pressed = this.underMouse();
    if (!InputManager.onActionReleased("select")) return;
    const target = this.underMouse();
    if (target && target === this.pressed) this.menu.open(target);
    this.pressed = undefined;
  }

  private underMouse() {
    const point = Camera.screenToWorld(InputManager.getMousePos());
    return this.stations.find((station) => this.launcherOf(station).contains(point));
  }

  private startShooting(station: Station) {
    const launcher = this.launcherOf(station);
    if (launcher.queue.length === 0) {
      toast(`Nobody waits at ${station.name}`, "info");
      return;
    }
    this.menu.close();
    this.shootMode.enter({
      canShoot: () => launcher.queue.length > 0,
      label: () => `Shooting · ${station.name} · waiting ${launcher.queue.length}`,
      pull: (from, to) => launcher.pull(from, to),
      release: () => launcher.release(),
      dropAim: () => launcher.dropAim(),
    });
  }

  private launchableItems(station: Station) {
    return LAUNCH_ITEM_IDS.filter((item) => {
      if (this.store.get(item) <= 0) return false;
      return !station.isLauncher || LAUNCH_ITEMS[item].fromLauncher;
    });
  }

  private startShootingItem(station: Station, item: LaunchItemID) {
    if (station.isLauncher && !LAUNCH_ITEMS[item].fromLauncher) return;
    if (this.store.get(item) <= 0) {
      toast(`No ${RESOURCES[item].name} left`, "info");
      return;
    }
    const launcher = this.launcherOf(station);
    this.menu.close();
    this.shootMode.enter({
      canShoot: () => this.stations.includes(station) && this.store.get(item) > 0,
      label: () => `${RESOURCES[item].name} · ${station.name} · left ${this.store.get(item)}`,
      pull: (from, to) => launcher.pull(from, to, !station.isLauncher),
      release: () => this.fireItem(station, item),
      dropAim: () => launcher.dropAim(),
    });
  }

  private fireItem(station: Station, item: LaunchItemID) {
    const launcher = this.launcherOf(station);
    const aim = launcher.takeAim();
    if (!aim) return;
    if (!this.store.pay({ [item]: 1 }, FlowID.itemUse, ResourcesID[item])) return; // telemetry: flow reason
    const data = LAUNCH_ITEMS[item];
    const origin = station.transform.getPosition();
    if (data.kind === "flare") {
      this.scene.spawnActor(
        new Flare({
          position: origin,
          direction: aim.direction,
          power: aim.power,
          item: data,
        }),
      );
      return;
    }
    if (data.kind === "driller") {
      this.scene.spawnActor(
        new Driller({
          position: origin,
          direction: aim.direction,
          passThrough: launcher.tiles,
          item: data,
        }),
      );
      return;
    }
    if (data.kind === "magicBarrier") {
      const probe = new PilotProbe({
        position: origin,
        direction: aim.direction,
        power: aim.power,
        passThrough: launcher.tiles,
        item: data,
        onDeploy: (pos) =>
          this.scene.spawnActor(
            new MagicBarrier({
              position: pos,
              radius: data.barrierRadius,
              durationHours: data.barrierHours,
            }),
          ),
      });
      this.scene.spawnActor(probe);
      const flight = probe.getComponent(PilotFlight);
      assert(flight !== undefined, "PilotProbe has no PilotFlight");
      this.pilotMode.enter(flight.asPilotable(RESOURCES[item].name));
    }
  }

  public launcherOf(station: Station) {
    const launcher = station.getComponent(Launcher);
    assert(launcher !== undefined, `Station ${station.name} has no Launcher`);
    return launcher;
  }
}
