import PragmaComponent from "@pragma/component";
import { AGH_UPGRADES, type AghUpgradeID, type AghUpgradeLevel } from "../../content/agh";
import { BuildingsID } from "../../content/structures";
import Conditions from "../../systems/core/conditions";
import GameEvents from "../../systems/core/gameEvents";
import PlayerStats from "../../systems/core/playerStats";
import Workforce from "../../systems/dwarfs/workforce";
import Transport from "../../systems/mine/transport";
import AghUI from "../../ui/buildings/agh";
import { toast } from "../../ui/elements/toast";

export default class Agh extends PragmaComponent {
  private readonly levels = new Map<AghUpgradeID, number>();
  declare private transport: Transport;
  declare private conditions: Conditions;
  declare private playerStats: PlayerStats;
  declare private workforce: Workforce;
  declare private window: AghUI;

  awake(): void {
    this.transport = this.scene.getSystem(Transport);
    this.conditions = this.scene.getSystem(Conditions);
    this.playerStats = this.scene.getSystem(PlayerStats);
    this.workforce = this.scene.getSystem(Workforce);
    this.onActorEvent("open", () => this.open());
    this.window = new AghUI({
      connected: () => this.isConnected,
      levelOf: (id) => this.levelOf(id),
      maxLevelOf: (id) => this.maxLevelOf(id),
      nextLevel: (id) => this.nextLevel(id),
      missing: (id) => this.missingFor(id),
      upgrade: (id) => this.upgrade(id),
    });
    const events = this.scene.getSystem(GameEvents);
    this.connect(events.player.unlocked, () => this.window.refresh());
    this.connect(events.phase.changed, () => this.window.refresh());
    this.connect(events.rails.changed, () => this.window.refresh());
    this.connect(events.buildings.changed, () => this.window.refresh());
  }

  update(): void {
    this.window.update();
  }

  destroy(): void {
    this.window.close();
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
    this.levels.set(id, this.levelOf(id) + 1);
    next.apply({ playerStats: this.playerStats, workforce: this.workforce });
    toast(`${next.title} researched`, "success");
    return true;
  }
}
