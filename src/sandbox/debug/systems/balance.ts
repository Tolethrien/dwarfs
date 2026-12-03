import PragmaSystem from "@pragma/system";
import AxiomMath from "@axiom/math";
import { runWorker } from "@axiom/worker";
import { debug } from "@debug";
import type {
  BalanceOptional,
  BalanceReport,
  BalanceResource,
  RecordAmounts,
  RecordBalance,
} from "@/core/debugger/modules/record/report";
import { STORAGE } from "../../game/components/common/storage";
import { BUILD_ELEMENTS, BuildElementID } from "../../game/content/build";
import { PHASE_IDS, PhaseID } from "../../game/content/phases";
import { QUESTS, QuestID } from "../../game/content/quests";
import { ResourcesID } from "../../game/content/resources";
import { phaseAtLeast } from "../../game/conditions/phaseAtLeast";
import { toast } from "../../game/ui/elements/toast";
import { generateZones, type ZonesInput } from "../balance";
import { action, choice, control, page } from "../pages";
import { amountsOf, balanceSnapshot, RECORD } from "./record";

const BALANCE = {
  seeds: { count: 5, max: 1_000_000 },
  // fazy.md: Phase 1 takes about 30 minutes; the rest has no length yet
  phaseMinutes: { [PhaseID.phase1]: 30 } as Partial<Record<PhaseID, number>>,
  // the directive whose reward ends the phase
  directive: { [PhaseID.phase1]: QuestID.phase1Camp } as Partial<Record<PhaseID, QuestID>>,
  // the intro puts these up before the player builds anything
  prebuilt: ["tavern"],
  workerTimeoutMs: 120_000,
};

const PHASE = choice(PHASE_IDS, (id) => PhaseID[id]);

// what the phase's zone holds against what the phase costs, on several seeds, without playing
// (.plans/bilans-fazy.md); the profiler's Sessions tab shows the file
export default class BalanceDebug extends PragmaSystem {
  private running = false;

  awake(): void {
    page("tools", "balance", "Phase balance", "Generates maps on fresh seeds and weighs what the phase's zone holds against what its directive costs; the result goes to .MisaRecords and the profiler's Sessions tab.", () => [
      action("balance", "run", "Weigh a phase", [
        { key: "seeds", control: control.number(1), value: BALANCE.seeds.count },
        { key: "phase", control: PHASE.control, value: PHASE.names[0] },
      ], (args) => this.run(Number(args.seeds), PHASE.id(args.phase))),
    ]);
  }

  private async run(count: number, phase: PhaseID) {
    if (this.running) return;
    this.running = true;
    const seeds = Array.from({ length: Math.max(1, count) }, () => AxiomMath.randomInt(0, BALANCE.seeds.max));
    toast(`Weighing ${PhaseID[phase]} on ${seeds.length} maps…`);
    try {
      const input: ZonesInput = { seeds: seeds, phase: phase };
      const zones = await runWorker<ZonesInput, RecordAmounts[]>(
        {
          create: () => new Worker(new URL("../balance.worker.ts", import.meta.url), { type: "module" }),
          inline: (job) => generateZones(job),
          onFallback: (reason) => debug.log.warn("phase balance runs on the main thread, the worker did not start", reason),
          timeoutMs: BALANCE.workerTimeoutMs,
        },
        input,
      );
      debug.record.saveBalance(phaseBalance(phase, seeds, zones, balanceSnapshot()));
      toast("Phase balance saved, see the profiler's Sessions tab", "success");
    } catch (error) {
      debug.log.error("phase balance failed", error);
      toast("Phase balance failed, see the console", "error");
    } finally {
      this.running = false;
    }
  }
}

function phaseBalance(phase: PhaseID, seeds: number[], zones: RecordAmounts[], balance: RecordBalance): BalanceReport {
  const start = amountsOf(STORAGE.start);
  const goals = RECORD.phaseGoals[phase];
  const required = mineCost(sumOf(goals.map((goal) => goalCost(balance, goal))), balance);
  const supplies = zones.map((zone) => {
    const supply: RecordAmounts = {};
    for (const [block, count] of Object.entries(zone))
      for (const [resource, amount] of Object.entries(balance.drops[block] ?? {}))
        supply[resource] = (supply[resource] ?? 0) + count * amount;
    for (const [resource, amount] of Object.entries(start)) supply[resource] = (supply[resource] ?? 0) + amount;
    return supply;
  });
  const beerName = ResourcesID[ResourcesID.beer];
  const resources: Record<string, BalanceResource> = {};
  const names = new Set([...supplies.flatMap((supply) => Object.keys(supply)), ...Object.keys(required)]);
  names.delete(beerName);
  for (const name of names)
    resources[name] = { supply: supplies.map((supply) => supply[name] ?? 0), required: required[name] ?? 0 };
  const stoneName = ResourcesID[ResourcesID.stone];
  const stone = resources[stoneName];
  const stoneSurplus = stone ? Math.max(0, median(stone.supply) - stone.required) : 0;
  const minutes = BALANCE.phaseMinutes[phase] ?? 0;
  const days = (minutes * 60) / (balance.hourLength * 24);
  const directive = BALANCE.directive[phase];
  const reward = QUESTS.find((quest) => quest.id === directive)?.rewards?.resources?.[ResourcesID.beer] ?? 0;
  return {
    kind: "balance",
    date: new Date().toISOString(),
    phase: PhaseID[phase],
    seeds: seeds,
    balance: balance,
    zones: zones,
    resources: resources,
    required: required,
    optional: optionalBuilds(phase, goals, balance),
    beer: {
      start: start[beerName] ?? 0,
      subsidy: phase === PhaseID.phase1 ? balance.subsidy.beer * days : 0,
      reward: reward,
      stoneSale: (stoneSurplus * balance.shipment.beer) / balance.shipment.stone,
      required: required[beerName] ?? 0,
      days: days,
    },
  };
}

function goalCost(balance: RecordBalance, goal: string): RecordAmounts {
  const hq = /^hq(\d+)$/.exec(goal);
  if (hq) return balance.hqLevels.find((level) => level.level === Number(hq[1]))?.cost ?? {};
  return balance.build[goal]?.cost ?? {};
}

// smelted goods spelled out in what the mine gives: their recipe's input and the furnace's coal
function mineCost(cost: RecordAmounts, balance: RecordBalance): RecordAmounts {
  const result: RecordAmounts = {};
  const add = (resource: string, amount: number) => (result[resource] = (result[resource] ?? 0) + amount);
  const coal = ResourcesID[ResourcesID.coal];
  for (const [resource, amount] of Object.entries(cost)) {
    const recipe = Object.values(balance.recipes).find((candidate) => (candidate.output[resource] ?? 0) > 0);
    if (!recipe) {
      add(resource, amount);
      continue;
    }
    const batches = amount / recipe.output[resource];
    for (const [input, perBatch] of Object.entries(recipe.input)) add(input, perBatch * batches);
    add(coal, batches * recipe.hours * balance.coalPerHour);
  }
  return result;
}

function optionalBuilds(phase: PhaseID, goals: string[], balance: RecordBalance): BalanceOptional[] {
  const optional: BalanceOptional[] = [];
  for (const id of Object.keys(BUILD_ELEMENTS).map(Number) as BuildElementID[]) {
    const name = BuildElementID[id];
    const entry = balance.build[name];
    if (goals.includes(name) || BALANCE.prebuilt.includes(name)) continue;
    if (Object.keys(entry.cost).length === 0 || !availableIn(phase, id)) continue;
    optional.push({ name: name, cost: mineCost(entry.cost, balance), once: entry.building !== null });
  }
  for (const [name, cost] of Object.entries(balance.research ?? {}))
    optional.push({ name: `agh:${name}`, cost: mineCost(cost, balance), once: true });
  return optional;
}

// conditions need a scene, so a later phase is told by its condition's text
function availableIn(phase: PhaseID, id: BuildElementID) {
  const requires = BUILD_ELEMENTS[id].requires?.describe();
  if (requires === undefined) return true;
  return !PHASE_IDS.some((later) => later > phase && phaseAtLeast(later).describe() === requires);
}

function sumOf(costs: RecordAmounts[]) {
  const total: RecordAmounts = {};
  for (const cost of costs) for (const [resource, amount] of Object.entries(cost)) total[resource] = (total[resource] ?? 0) + amount;
  return total;
}

function median(values: number[]) {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
