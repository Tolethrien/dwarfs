import PragmaSystem from "@pragma/system";
import type { Signal } from "@axiom/events";
import { BlocksID } from "../../content/blocks";
import { getRandomDwarfName } from "../../content/dwarfs";
import GameEvents from "./gameEvents";
import { savedSection, type SaveIn, type SaveOut } from "../../save/saveFile";

export interface PlayerSignals {
  unlocked: Signal<string>;
}

const PLAYER_START = {
  plans: [] as string[],
};

// the player's own record: who signed the directive, what they did since
export default class PlayerStats extends PragmaSystem {
  public name = getRandomDwarfName();
  private readonly mined = new Map<BlocksID, number>();
  private readonly plans = new Set<string>(PLAYER_START.plans);
  private total = 0;
  declare private events: GameEvents;

  awake(): void {
    this.events = this.scene.getSystem(GameEvents);
    this.connect(this.events.terrain.mined, (struck) => this.countMined(struck.type));
    const saved = savedSection(this.scene, "player");
    if (saved) this.load(saved);
  }

  public save(out: SaveOut) {
    out.string(this.name);
    out.list(this.plans, (plan) => out.string(plan));
    out.map(this.mined, (block, count) => {
      out.enumId("blocks", block);
      out.u32(count);
    });
    out.u32(this.total);
  }

  private load(saved: SaveIn) {
    this.name = saved.string();
    this.plans.clear();
    saved.readEach(() => this.plans.add(saved.string()));
    saved.readEach(() => {
      const block = saved.tryEnumId("blocks");
      const count = saved.u32();
      if (block !== undefined) this.mined.set(block, count);
    });
    this.total = saved.u32();
  }

  public unlock(plan: string) {
    if (this.plans.has(plan)) return;
    this.plans.add(plan);
    this.events.player.unlocked.emit(plan);
  }

  public hasPlan(plan: string) {
    return this.plans.has(plan);
  }

  // telemetry: the plans go to the session recording's header
  public get planList(): readonly string[] {
    return [...this.plans];
  }

  public get minedList(): ReadonlyMap<BlocksID, number> {
    return this.mined;
  }

  public minedOf(block: BlocksID) {
    return this.mined.get(block) ?? 0;
  }

  public get minedTotal() {
    return this.total;
  }

  private countMined(block: BlocksID) {
    this.mined.set(block, this.minedOf(block) + 1);
    this.total++;
  }
}
