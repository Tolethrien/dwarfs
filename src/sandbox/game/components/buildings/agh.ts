import PragmaComponent from "@pragma/component";
import type { Signal } from "@axiom/events";
import { AGH_UPGRADES, AghUpgradeID, type AghUpgradeLevel } from "../../content/agh";
import { BuildingsID } from "../../content/structures";
import { FlowID, formatMissing, type ResourceCost } from "../../content/resources";
import { CAMP_STORE } from "../../sceneData";
import type { Stock } from "../common/storage";
import Conditions from "../../systems/core/conditions";
import GameEvents from "../../systems/core/gameEvents";
import PlayerStats from "../../systems/core/playerStats";
import Workforce from "../../systems/dwarfs/workforce";
import Transport from "../../systems/mine/transport";
import AghUI from "../../ui/buildings/agh";
import { toast } from "../../ui/elements/toast";
import type { SaveIn, SaveOut, SavedProps } from "../../save/saveFile";

// telemetry: for the session recording
export interface AghResearched {
  id: AghUpgradeID;
  level: number;
}
export interface AghSignals {
  researched: Signal<AghResearched>;
}

export default class Agh extends PragmaComponent {
  private readonly levels = new Map<AghUpgradeID, number>();
  declare private transport: Transport;
  declare private conditions: Conditions;
  declare private playerStats: PlayerStats;
  declare private workforce: Workforce;
  declare private store: Stock;
  declare private window: AghUI;
  declare private events: GameEvents; // telemetry: research signal
  private saved: SaveIn | undefined;

  constructor(internal: InternalPCProps, props: SavedProps = {}) {
    super(internal);
    this.saved = props.saved;
  }

  awake(): void {
    this.transport = this.scene.getSystem(Transport);
    this.conditions = this.scene.getSystem(Conditions);
    this.playerStats = this.scene.getSystem(PlayerStats);
    this.workforce = this.scene.getSystem(Workforce);
    this.store = this.scene.sharedData.require(CAMP_STORE);
    this.events = this.scene.getSystem(GameEvents); // telemetry: research signal
    if (this.saved) {
      this.load(this.saved);
      this.saved = undefined;
    }
    this.onActorEvent("open", () => this.open());
    this.window = new AghUI({
      connected: () => this.isConnected,
      levelOf: (id) => this.levelOf(id),
      maxLevelOf: (id) => this.maxLevelOf(id),
      nextLevel: (id) => this.nextLevel(id),
      missing: (id) => this.missingFor(id),
      lacking: (cost) => this.store.missing(cost),
      upgrade: (id) => this.upgrade(id),
    });
    this.connect(this.events.player.unlocked, () => this.window.refresh());
    this.connect(this.events.phase.changed, () => this.window.refresh());
    this.connect(this.events.rails.changed, () => this.window.refresh());
    this.connect(this.events.buildings.changed, () => this.window.refresh());
  }

  update(): void {
    this.window.update();
  }

  destroy(): void {
    this.window.close();
  }

  // what the research gave (plans, gear levels) is in their own owners' saves, it isn't applied again
  public save(out: SaveOut) {
    out.map(this.levels, (id, level) => {
      out.enumId("agh", id);
      out.u8(level);
    });
  }

  private load(saved: SaveIn) {
    saved.readEach(() => {
      const id = saved.tryEnumId("agh");
      const level = saved.u8();
      if (id !== undefined) this.levels.set(id, level);
    });
  }

  public open() {
    this.window.open();
  }

  public levelOf(id: AghUpgradeID) {
    return this.levels.get(id) ?? 0;
  }

  public maxLevelOf(id: AghUpgradeID) {
    return AGH_UPGRADES[id].levels.length;
  }

  public isMaxed(id: AghUpgradeID) {
    return this.levelOf(id) >= this.maxLevelOf(id);
  }

  public nextLevel(id: AghUpgradeID): AghUpgradeLevel | undefined {
    return AGH_UPGRADES[id].levels[this.levelOf(id)];
  }

  public get isConnected() {
    return this.transport.isConnected(BuildingsID.agh);
  }

  public missingFor(id: AghUpgradeID) {
    const requires = AGH_UPGRADES[id].requires;
    return requires ? this.conditions.missing(requires) : [];
  }

  public upgrade(id: AghUpgradeID) {
    if (!this.isConnected) {
      toast("AGH is not connected to the network", "error");
      return false;
    }
    if (this.missingFor(id).length > 0) return false;
    const next = this.nextLevel(id);
    if (next === undefined) return false;
    if (!this.pay(next.cost, id)) return false;
    this.levels.set(id, this.levelOf(id) + 1);
    next.apply({ playerStats: this.playerStats, workforce: this.workforce });
    this.events.agh.researched.emit({ id: id, level: this.levelOf(id) }); // telemetry: research signal
    toast(`${next.title} researched`, "success");
    return true;
  }

  private pay(cost: ResourceCost, id: AghUpgradeID) {
    const lacking = this.store.missing(cost);
    if (lacking.length > 0) {
      toast(`Not enough to research: ${formatMissing(lacking)} short`, "error");
      return false;
    }
    return this.store.pay(cost, FlowID.research, AghUpgradeID[id]); // telemetry: flow reason
  }
}
