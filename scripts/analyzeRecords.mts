import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  BalanceReport,
  RecordAmounts,
  RecordBall,
  RecordBalance,
  RecordEvent,
  RecordHeader,
  RecordLine,
  RecordSample,
  RecordSummary,
  RecordTimes,
} from "../src/core/debugger/modules/record/report";

const RECORDS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".MisaRecords");

type BeerGroup = "subsidy" | "stone" | "market" | "rewards" | "wages" | "hires" | "research" | "building" | "other";

const METRICS = {
  researchHours: 2,
  quietHours: 1.5,
  phaseMinutes: { phase1: 30 } as Record<string, number>,
  plenty: 4,
  decisions: new Set(["shot", "pay", "shipmentSet", "smelterOrdered", "smelterCancelled", "researched"]),
  milestones: new Set(["built", "hqUpgraded", "researched", "phase", "plan", "shaftDeepened"]),
  beerGroups: ["subsidy", "stone", "market", "rewards", "wages", "hires", "research", "building", "other"] as readonly BeerGroup[],
  beerGroupOf: {
    subsidy: "subsidy",
    bailout: "subsidy",
    stoneShipment: "stone",
    marketSell: "market",
    marketBuy: "market",
    questReward: "rewards",
    hqReward: "rewards",
    story: "rewards",
    wage: "wages",
    hire: "hires",
    promotion: "hires",
    research: "research",
    build: "building",
    hqUpgrade: "building",
    intro: "building",
  } as Record<string, BeerGroup>,
};

interface Session {
  name: string;
  label: string;
  header: RecordHeader;
  samples: RecordSample[];
  balls: RecordBall[];
  events: RecordEvent[];
  summary: RecordSummary | null;
  aborted: string | null;
}

interface MilestoneEntry {
  gameH: number;
  nomMin: number;
  type: string;
  data: Record<string, unknown>;
}

interface GoalEntry {
  goal: string;
  unlocked: number | null;
  affordable: number | null;
  done: number | null;
}

interface ResourceRow {
  resource: string;
  start: number;
  income: number;
  spent: number;
  end: number;
}

interface BeerDayRow {
  day: number;
  groups: Record<BeerGroup, number>;
  net: number;
  withoutSubsidy: number;
  endBeer: number;
}

interface ZoneRow {
  block: string;
  start: number;
  rem: number;
  mined: number;
  pct: number;
  ballShare: number;
}

interface BallStats {
  count: number;
  fromH: number;
  toH: number;
  avgFlight: number;
  beerPerSec: number;
  blkPerSec: number;
  secPerHit: number;
  secPerTouch: number;
  nearBlk: number | null;
  firstHit: number | null;
  avgMaxGap: number;
  wagePerBall: number;
  valPerBall: number;
  roi: number;
  zeroIronPct: number;
}

interface ClassRow {
  class: string;
  shifts: number;
  flight: number;
  wageCost: number;
  hireCost: number;
  value: number;
  blocks: number;
}

interface ResearchRow {
  atH: number;
  upgrade: string;
  before: number;
  after: number;
}

interface BodyRow {
  kind: string;
  hits: number;
  blocks: number;
  value: number;
}

interface StateSummary {
  sum: number;
  shares: Record<string, number>;
}

interface StationSummary extends StateSummary {
  name: string;
}

interface QuietStretch {
  hours: number;
  nomSec: number;
  fromH: number;
  toH: number;
}

interface SessionMetrics {
  session: Session;
  durGame: number;
  durNomMin: number;
  durRealMin: number;
  avgSpeed: number;
  endReal: number;
  speedSec: Record<number, number>;
  phaseMin: number;
  phaseTarget: number | null;
  phaseReached: boolean;
  smelterH: number | null;
  aghH: number | null;
  hq2H: number | null;
  phase2H: number | null;
  milestones: MilestoneEntry[];
  goals: GoalEntry[];
  bnShare: Record<string, number>;
  bnMissing: Record<string, number>;
  resUse: ResourceRow[];
  beerByFlow: Record<string, number>;
  beerDays: BeerDayRow[];
  beerIn: number;
  beerOut: number;
  beerSub: number;
  beerNet: number;
  beerNoSub: number;
  minBeer: number;
  minBeerH: number;
  maxBeer: number;
  endBeer: number;
  daysNoSub: number | null;
  iron20H: number | null;
  iron60H: number | null;
  coal24H: number | null;
  zoneUse: ZoneRow[];
  ballsAll: BallStats;
  quartiles: BallStats[];
  classReturns: ClassRow[];
  researchReturns: ResearchRow[];
  bodies: BodyRow[];
  buildSpend: Record<string, number>;
  smelter: StateSummary;
  stations: StationSummary[];
  decCount: number;
  quiet: QuietStretch[];
}

function fmt(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";
  if (!Number.isFinite(value)) return "inf";
  return value.toFixed(digits);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((first, second) => first - second);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pricesOf(balance: RecordBalance): RecordAmounts {
  const prices: RecordAmounts = { beer: 1 };
  for (const [resource, good] of Object.entries(balance.market)) {
    prices[resource] = good.sell / good.pack;
  }
  if (balance.shipment.stone > 0) {
    prices.stone = balance.shipment.beer / balance.shipment.stone;
  }
  return prices;
}

function worth(amounts: RecordAmounts, prices: RecordAmounts): number {
  let total = 0;
  for (const [resource, amount] of Object.entries(amounts)) {
    total += amount * (prices[resource] ?? 0);
  }
  return total;
}

function yieldOf(mined: RecordAmounts, balance: RecordBalance): RecordAmounts {
  const total: RecordAmounts = {};
  for (const [block, count] of Object.entries(mined)) {
    for (const [resource, amount] of Object.entries(balance.drops[block] ?? {})) {
      total[resource] = (total[resource] ?? 0) + count * amount;
    }
  }
  return total;
}

function mineCost(cost: RecordAmounts, balance: RecordBalance): RecordAmounts {
  const result: RecordAmounts = {};
  const add = (resource: string, amount: number) => {
    result[resource] = (result[resource] ?? 0) + amount;
  };
  for (const [resource, amount] of Object.entries(cost)) {
    const recipe = Object.values(balance.recipes).find((candidate) => (candidate.output[resource] ?? 0) > 0);
    if (!recipe) {
      add(resource, amount);
      continue;
    }
    const batches = amount / recipe.output[resource];
    for (const [input, perBatch] of Object.entries(recipe.input)) add(input, perBatch * batches);
    add("coal", batches * recipe.hours * balance.coalPerHour);
  }
  return result;
}

function hitsOf(ball: RecordBall): number {
  let mined = 0;
  for (const count of Object.values(ball.mined)) mined += count;
  return ball.damaged + mined;
}

function isRepeatable(balance: RecordBalance, goal: string): boolean {
  const build = balance.build[goal];
  return build !== undefined && build.building === null;
}

function parseSession(filePath: string): Session | null {
  const name = path.basename(filePath);
  const rawLines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  let header: RecordHeader | null = null;
  const samples: RecordSample[] = [];
  const balls: RecordBall[] = [];
  const events: RecordEvent[] = [];
  let summary: RecordSummary | null = null;
  let aborted: string | null = null;
  for (const raw of rawLines) {
    if (!raw.trim()) continue;
    const line = JSON.parse(raw) as RecordLine;
    if (line.kind === "header") header = line;
    else if (line.kind === "sample") samples.push(line);
    else if (line.kind === "ball") balls.push(line);
    else if (line.kind === "event") events.push(line);
    else if (line.kind === "summary") summary = line;
    else if (line.kind === "aborted") aborted = line.reason;
  }
  if (!header) return null;
  const baseName = name.replace(/\.jsonl$/, "");
  const label = header.note ? `${baseName} (${header.note})` : baseName;
  return { name, label, header, samples, balls, events, summary, aborted };
}

function lastTime(session: Session): RecordTimes {
  return session.summary?.time ?? session.samples[session.samples.length - 1]?.time ?? session.header.time;
}

function stateSummaryOf(list: RecordAmounts[]): StateSummary {
  const totals: Record<string, number> = {};
  let sum = 0;
  for (const entry of list) {
    for (const [state, seconds] of Object.entries(entry)) {
      totals[state] = (totals[state] ?? 0) + seconds;
      sum += seconds;
    }
  }
  const shares: Record<string, number> = {};
  for (const [state, seconds] of Object.entries(totals)) {
    shares[state] = sum > 0 ? (seconds / sum) * 100 : 0;
  }
  return { sum, shares };
}

function computeBallStats(list: RecordBall[], startGame: number, balance: RecordBalance, prices: RecordAmounts): BallStats {
  let flight = 0;
  let blocks = 0;
  let hits = 0;
  let touches = 0;
  let value = 0;
  let wage = 0;
  let nearSum = 0;
  let nearCount = 0;
  let firstHitSum = 0;
  let firstHitCount = 0;
  let maxGapSum = 0;
  let zeroIron = 0;
  for (const ball of list) {
    flight += ball.flight;
    let ballBlocks = 0;
    for (const count of Object.values(ball.mined)) ballBlocks += count;
    blocks += ballBlocks;
    const ballHits = hitsOf(ball);
    hits += ballHits;
    touches += ballHits + ball.deflected;
    value += worth(yieldOf(ball.mined, balance), prices);
    wage += ball.wage;
    if (ball.nearestBlock !== null) {
      nearSum += ball.nearestBlock;
      nearCount++;
    }
    if (ball.firstHit !== null) {
      firstHitSum += ball.firstHit.seconds;
      firstHitCount++;
    }
    maxGapSum += ball.longestGap;
    if ((ball.mined.iron ?? 0) <= 0) zeroIron++;
  }
  const count = list.length;
  return {
    count,
    fromH: count > 0 ? list[0].launched.game - startGame : 0,
    toH: count > 0 ? list[count - 1].launched.game - startGame : 0,
    avgFlight: count > 0 ? flight / count : 0,
    beerPerSec: flight > 0 ? value / flight : 0,
    blkPerSec: flight > 0 ? blocks / flight : 0,
    secPerHit: hits > 0 ? flight / hits : 0,
    secPerTouch: touches > 0 ? flight / touches : 0,
    nearBlk: nearCount > 0 ? nearSum / nearCount : null,
    firstHit: firstHitCount > 0 ? firstHitSum / firstHitCount : null,
    avgMaxGap: count > 0 ? maxGapSum / count : 0,
    wagePerBall: count > 0 ? wage / count : 0,
    valPerBall: count > 0 ? value / count : 0,
    roi: wage > 0 ? value / wage : 0,
    zeroIronPct: count > 0 ? (zeroIron / count) * 100 : 0,
  };
}

function computeSessionMetrics(session: Session): SessionMetrics {
  const balance = session.header.balance;
  const prices = pricesOf(balance);
  const startGame = session.header.time.game;
  const endTime = lastTime(session);
  const durGame = endTime.game - startGame;
  const durNomMin = endTime.nominal / 60;
  const durRealMin = endTime.real / 60;
  const avgSpeed = endTime.nominal / Math.max(1, endTime.real);

  const nextPhase = session.events.find((event) => event.type === "phase" && event.data.phase !== session.header.phase);
  const phaseTime = nextPhase?.time ?? endTime;
  const phaseMin = phaseTime.real / 60;
  const phaseTarget = METRICS.phaseMinutes[session.header.phase] ?? null;

  const speedSec: Record<number, number> = {};
  let currentSpeed = session.header.speed || 1;
  let lastReal = 0;
  for (const event of session.events) {
    if (event.type === "speed") {
      speedSec[currentSpeed] = (speedSec[currentSpeed] ?? 0) + (event.time.real - lastReal);
      currentSpeed = Number(event.data.speed);
      lastReal = event.time.real;
    }
  }
  speedSec[currentSpeed] = (speedSec[currentSpeed] ?? 0) + (endTime.real - lastReal);

  const milestones: MilestoneEntry[] = session.events
    .filter((event) => METRICS.milestones.has(event.type))
    .map((event) => ({
      gameH: event.time.game - startGame,
      nomMin: event.time.nominal / 60,
      type: event.type,
      data: event.data,
    }));

  const findMilestone = (predicate: (entry: MilestoneEntry) => boolean) => milestones.find(predicate)?.gameH ?? null;
  const smelterH = findMilestone((entry) => entry.type === "built" && entry.data.building === "smelter");
  const aghH = findMilestone((entry) => entry.type === "built" && entry.data.building === "agh");
  const hq2H = findMilestone((entry) => entry.type === "hqUpgraded" && entry.data.level === 2);
  const phase2H = findMilestone((entry) => entry.type === "phase" && entry.data.phase === "phase2");

  const goalsMap = new Map<string, GoalEntry>();
  for (const event of session.events) {
    if (event.type !== "goal") continue;
    const goalName = String(event.data.goal);
    if (isRepeatable(balance, goalName)) continue;
    const entry = goalsMap.get(goalName) ?? { goal: goalName, unlocked: null, affordable: null, done: null };
    goalsMap.set(goalName, entry);
    const elapsed = event.time.game - startGame;
    const state = event.data.state;
    if (state === "unlocked" || state === "affordable" || state === "done") entry.unlocked ??= elapsed;
    if (state === "affordable" || state === "done") entry.affordable ??= elapsed;
    if (state === "done") entry.done ??= elapsed;
  }
  const goals = [...goalsMap.values()].filter((entry) => entry.unlocked !== null);

  const bnShare: Record<string, number> = {};
  const bnMissing: Record<string, number> = {};
  let bnPrev = session.header.time;
  let bnTotal = 0;
  let bnSamples = 0;
  for (const sample of session.samples) {
    const open = Object.keys(sample.phaseGoals).length > 0;
    const span = sample.time.game - bnPrev.game;
    if (open) {
      bnSamples++;
      const missingTotal: RecordAmounts = {};
      for (const missing of Object.values(sample.phaseGoals)) {
        for (const [resource, amount] of Object.entries(missing)) {
          missingTotal[resource] = (missingTotal[resource] ?? 0) + amount;
        }
      }
      for (const resource of Object.keys(missingTotal)) {
        bnMissing[resource] = (bnMissing[resource] ?? 0) + 1;
      }
      let best = "nothing";
      let bestVal = 0;
      for (const [resource, amount] of Object.entries(missingTotal)) {
        const val = worth(mineCost({ [resource]: amount }, balance), prices) || amount;
        if (val > bestVal) {
          best = resource;
          bestVal = val;
        }
      }
      bnShare[best] = (bnShare[best] ?? 0) + span;
      bnTotal += span;
    }
    bnPrev = sample.time;
  }
  for (const key of Object.keys(bnShare)) bnShare[key] = bnTotal > 0 ? bnShare[key] / bnTotal : 0;
  for (const key of Object.keys(bnMissing)) bnMissing[key] = bnSamples > 0 ? bnMissing[key] / bnSamples : 0;

  const resUse = new Map<string, ResourceRow>();
  const beerByFlow: Record<string, number> = {};
  const daysMap = new Map<number, BeerDayRow>();
  let minBeer = session.header.stock.beer ?? 0;
  let minBeerH = 0;
  let maxBeer = minBeer;

  let cumIron = 0;
  let cumCoal = 0;
  let iron20H: number | null = null;
  let iron60H: number | null = null;
  let coal24H: number | null = null;

  for (const sample of session.samples) {
    const beerNow = sample.stock.beer ?? 0;
    if (beerNow < minBeer) {
      minBeer = beerNow;
      minBeerH = sample.time.game - startGame;
    }
    if (beerNow > maxBeer) maxBeer = beerNow;

    const day = Math.floor(sample.time.game / 24) + 1;
    let dayEntry = daysMap.get(day);
    if (!dayEntry) {
      const groups = Object.fromEntries(METRICS.beerGroups.map((group) => [group, 0])) as Record<BeerGroup, number>;
      dayEntry = { day, groups, net: 0, withoutSubsidy: 0, endBeer: beerNow };
      daysMap.set(day, dayEntry);
    }
    dayEntry.endBeer = beerNow;

    for (const [flow, amounts] of Object.entries(sample.flows)) {
      if (flow === "debug") continue;
      for (const [resource, amount] of Object.entries(amounts)) {
        const row = resUse.get(resource) ?? {
          resource,
          start: session.header.stock[resource] ?? 0,
          income: 0,
          spent: 0,
          end: 0,
        };
        resUse.set(resource, row);
        if (amount > 0) row.income += amount;
        else row.spent -= amount;
      }
      const beerDelta = amounts.beer ?? 0;
      if (beerDelta !== 0) {
        beerByFlow[flow] = (beerByFlow[flow] ?? 0) + beerDelta;
        const group = METRICS.beerGroupOf[flow] ?? "other";
        dayEntry.groups[group] += beerDelta;
        dayEntry.net += beerDelta;
        if (METRICS.beerGroupOf[flow] !== "subsidy") dayEntry.withoutSubsidy += beerDelta;
      }
    }

    const mined = sample.flows.mined ?? {};
    cumIron += mined.ironOre ?? 0;
    cumCoal += mined.coal ?? 0;
    const elapsed = sample.time.game - startGame;
    if (iron20H === null && cumIron >= 20) iron20H = elapsed;
    if (iron60H === null && cumIron >= 60) iron60H = elapsed;
    if (coal24H === null && cumCoal >= 24) coal24H = elapsed;
  }

  const endStock = session.summary?.stock ?? session.samples[session.samples.length - 1]?.stock ?? session.header.stock;
  for (const resource of Object.keys(session.header.stock)) {
    if (!resUse.has(resource) && (session.header.stock[resource] > 0 || (endStock[resource] ?? 0) > 0)) {
      resUse.set(resource, {
        resource,
        start: session.header.stock[resource] ?? 0,
        income: 0,
        spent: 0,
        end: endStock[resource] ?? 0,
      });
    }
  }
  for (const row of resUse.values()) row.end = endStock[row.resource] ?? 0;

  const beerDays = [...daysMap.values()].sort((first, second) => first.day - second.day);
  let beerIn = 0;
  let beerOut = 0;
  let beerSub = 0;
  for (const [flow, amount] of Object.entries(beerByFlow)) {
    if (amount > 0) beerIn += amount;
    else beerOut -= amount;
    if (METRICS.beerGroupOf[flow] === "subsidy") beerSub += amount;
  }
  const beerNet = beerIn - beerOut;
  const beerNoSub = beerNet - beerSub;
  const lastDay = beerDays[beerDays.length - 1];
  const daysNoSub = lastDay && lastDay.withoutSubsidy < 0 ? (endStock.beer ?? 0) / -lastDay.withoutSubsidy : null;

  const samePhaseSamples = session.samples.filter((sample) => sample.phase === session.header.phase);
  const endZone = samePhaseSamples[samePhaseSamples.length - 1]?.zone ?? session.header.zone;
  const ballMinedTotals: Record<string, number> = {};
  for (const ball of session.balls) {
    for (const [block, count] of Object.entries(ball.mined)) {
      ballMinedTotals[block] = (ballMinedTotals[block] ?? 0) + count;
    }
  }
  const totalBallBlocks = Object.values(ballMinedTotals).reduce((acc, count) => acc + count, 0);
  const zoneUse: ZoneRow[] = Object.keys(session.header.zone).map((block) => {
    const start = session.header.zone[block] ?? 0;
    const rem = endZone[block] ?? 0;
    const mined = start - rem;
    return {
      block,
      start,
      rem,
      mined,
      pct: start > 0 ? (mined / start) * 100 : 0,
      ballShare: totalBallBlocks > 0 ? ((ballMinedTotals[block] ?? 0) / totalBallBlocks) * 100 : 0,
    };
  });

  const completedBalls = session.balls.filter((ball) => !ball.unfinished);
  const ballsAll = computeBallStats(completedBalls, startGame, balance, prices);
  const quartileSize = Math.max(1, Math.ceil(completedBalls.length / 4));
  const quartiles: BallStats[] = [];
  for (let index = 0; index < 4; index++) {
    const slice = completedBalls.slice(index * quartileSize, (index + 1) * quartileSize);
    if (slice.length > 0) quartiles.push(computeBallStats(slice, startGame, balance, prices));
  }

  const classMap = new Map<string, ClassRow>();
  for (const ball of completedBalls) {
    const row = classMap.get(ball.class) ?? {
      class: ball.class,
      shifts: 0,
      flight: 0,
      wageCost: 0,
      hireCost: 0,
      value: 0,
      blocks: 0,
    };
    classMap.set(ball.class, row);
    row.shifts++;
    row.flight += ball.flight;
    row.wageCost += ball.wage;
    row.value += worth(yieldOf(ball.mined, balance), prices);
    for (const count of Object.values(ball.mined)) row.blocks += count;
  }
  for (const event of session.events) {
    if (event.type !== "enlisted") continue;
    const row = classMap.get(String(event.data.class));
    if (row) row.hireCost += worth(balance.hireCosts?.[row.class] ?? balance.hireCost ?? {}, prices);
  }
  const classReturns = [...classMap.values()];

  const incomeBetween = (from: number, to: number) => {
    let val = 0;
    for (const sample of session.samples) {
      if (sample.time.game > from && sample.time.game <= to) {
        val += worth(sample.flows.mined ?? {}, prices);
      }
    }
    return val / METRICS.researchHours;
  };
  const researchReturns: ResearchRow[] = session.events
    .filter((event) => event.type === "researched")
    .map((event) => ({
      atH: event.time.game - startGame,
      upgrade: `${event.data.upgrade} ${event.data.level}`,
      before: incomeBetween(event.time.game - METRICS.researchHours, event.time.game),
      after: incomeBetween(event.time.game, event.time.game + METRICS.researchHours),
    }));

  const bodyMap = new Map<string, BodyRow>();
  for (const ball of session.balls) {
    const kinds = Object.keys(ball.bodyHits);
    for (const kind of kinds) {
      const row = bodyMap.get(kind) ?? { kind, hits: 0, blocks: 0, value: 0 };
      bodyMap.set(kind, row);
      row.hits += ball.bodyHits[kind];
    }
    const main = kinds.sort((first, second) => ball.bodyHits[second] - ball.bodyHits[first])[0];
    if (!main) continue;
    const row = bodyMap.get(main);
    if (!row) continue;
    for (const count of Object.values(ball.minedAfterBody)) row.blocks += count;
    row.value += worth(yieldOf(ball.minedAfterBody, balance), prices);
  }
  const buildSpend: Record<string, number> = {};
  for (const event of session.events) {
    if (event.type !== "pay" || event.data.flow !== "build") continue;
    const what = String(event.data.what);
    buildSpend[what] = (buildSpend[what] ?? 0) - worth(event.data.amounts as RecordAmounts, prices);
  }

  const smelter = stateSummaryOf(session.samples.flatMap((sample) => (sample.smelter ? [sample.smelter] : [])));
  const stationMap = new Map<string, RecordAmounts[]>();
  for (const sample of session.samples) {
    for (const [station, seconds] of Object.entries(sample.stations)) {
      const list = stationMap.get(station) ?? [];
      stationMap.set(station, list);
      list.push(seconds);
    }
  }
  const stations: StationSummary[] = [...stationMap].map(([name, list]) => ({ name, ...stateSummaryOf(list) }));

  const decEvents = session.events.filter((event) => METRICS.decisions.has(event.type));
  const decTimes = [session.header.time, ...decEvents.map((event) => event.time), endTime];
  const quiet: QuietStretch[] = [];
  for (let index = 1; index < decTimes.length; index++) {
    const hours = decTimes[index].game - decTimes[index - 1].game;
    if (hours >= METRICS.quietHours) {
      quiet.push({
        hours,
        nomSec: decTimes[index].nominal - decTimes[index - 1].nominal,
        fromH: decTimes[index - 1].game - startGame,
        toH: decTimes[index].game - startGame,
      });
    }
  }
  quiet.sort((first, second) => second.hours - first.hours);

  return {
    session,
    durGame,
    durNomMin,
    durRealMin,
    avgSpeed,
    endReal: endTime.real,
    speedSec,
    phaseMin,
    phaseTarget,
    phaseReached: Boolean(nextPhase),
    smelterH,
    aghH,
    hq2H,
    phase2H,
    milestones,
    goals,
    bnShare,
    bnMissing,
    resUse: [...resUse.values()],
    beerByFlow,
    beerDays,
    beerIn,
    beerOut,
    beerSub,
    beerNet,
    beerNoSub,
    minBeer,
    minBeerH,
    maxBeer,
    endBeer: endStock.beer ?? 0,
    daysNoSub,
    iron20H,
    iron60H,
    coal24H,
    zoneUse,
    ballsAll,
    quartiles,
    classReturns,
    researchReturns,
    bodies: [...bodyMap.values()],
    buildSpend,
    smelter,
    stations,
    decCount: decEvents.length,
    quiet,
  };
}

function printBalanceDiffs(metricsList: SessionMetrics[]) {
  if (metricsList.length < 2) return;
  console.log("=== BALANCE SNAPSHOT DIFFS ===");
  const base = metricsList[0].session;
  const baseStr = JSON.stringify(base.header.balance);
  let anyDiff = false;
  for (let index = 1; index < metricsList.length; index++) {
    const current = metricsList[index].session;
    if (JSON.stringify(current.header.balance) === baseStr) continue;
    anyDiff = true;
    console.log(`Diff ${base.label} -> ${current.label}:`);
    const baseBalance = base.header.balance as unknown as Record<string, unknown>;
    const curBalance = current.header.balance as unknown as Record<string, unknown>;
    for (const key of new Set([...Object.keys(baseBalance), ...Object.keys(curBalance)])) {
      if (JSON.stringify(baseBalance[key]) === JSON.stringify(curBalance[key])) continue;
      const baseVal = baseBalance[key];
      const curVal = curBalance[key];
      const bothObjects =
        typeof baseVal === "object" &&
        !Array.isArray(baseVal) &&
        baseVal !== null &&
        typeof curVal === "object" &&
        !Array.isArray(curVal) &&
        curVal !== null;
      if (bothObjects) {
        const baseRec = baseVal as Record<string, unknown>;
        const curRec = curVal as Record<string, unknown>;
        for (const subKey of new Set([...Object.keys(baseRec), ...Object.keys(curRec)])) {
          if (JSON.stringify(baseRec[subKey]) !== JSON.stringify(curRec[subKey])) {
            console.log(`  ${key}.${subKey}: ${JSON.stringify(baseRec[subKey])} -> ${JSON.stringify(curRec[subKey])}`);
          }
        }
      } else {
        console.log(`  ${key}: ${JSON.stringify(baseVal)} -> ${JSON.stringify(curVal)}`);
      }
    }
  }
  if (!anyDiff) console.log("All selected sessions share an IDENTICAL balance snapshot.");
  console.log("");
}

function printSummaryTable(metricsList: SessionMetrics[]) {
  console.log("=== SESSIONS COMPARISON ===");
  const header = [
    "Session".padEnd(24),
    "Nom(m)".padStart(6),
    "Real(m)".padStart(7),
    "Spd".padStart(5),
    "Game(h)".padStart(7),
    "Sm/AG/HQ/P2 (h)".padStart(19),
    "Balls".padStart(5),
    "ROI".padStart(5),
    "Q1->Q4 b/s".padStart(13),
    "Beer(min/end)".padStart(14),
    "NoSub".padStart(6),
    "Fe60h".padStart(6),
  ].join(" | ");
  console.log(header);
  console.log("-".repeat(header.length));
  for (const entry of metricsList) {
    const firstQ = entry.quartiles[0];
    const lastQ = entry.quartiles[entry.quartiles.length - 1];
    const milestonesStr = `${fmt(entry.smelterH, 0)}/${fmt(entry.aghH, 0)}/${fmt(entry.hq2H, 0)}/${fmt(entry.phase2H, 0)}`;
    const quartileStr = firstQ && lastQ ? `${fmt(firstQ.beerPerSec, 3)}->${fmt(lastQ.beerPerSec, 3)}` : "-";
    const beerStr = `${fmt(entry.minBeer, 0)}/${fmt(entry.endBeer, 0)}`;
    console.log(
      [
        entry.session.label.slice(0, 24).padEnd(24),
        fmt(entry.durNomMin, 1).padStart(6),
        fmt(entry.phaseMin, 1).padStart(7),
        `${fmt(entry.avgSpeed, 1)}x`.padStart(5),
        fmt(entry.durGame, 1).padStart(7),
        milestonesStr.padStart(19),
        String(entry.ballsAll.count).padStart(5),
        `${fmt(entry.ballsAll.roi, 2)}x`.padStart(5),
        quartileStr.padStart(13),
        beerStr.padStart(14),
        fmt(entry.beerNoSub, 0).padStart(6),
        fmt(entry.iron60H, 0).padStart(6),
      ].join(" | "),
    );
  }
  console.log("");
}

function sessionStatus(metrics: SessionMetrics): string {
  if (metrics.phaseReached) return "REACHED NEXT PHASE";
  if (metrics.session.aborted) return `ABORTED(${metrics.session.aborted})`;
  return "INCOMPLETE";
}

function printSessionDetails(metrics: SessionMetrics) {
  const session = metrics.session;
  console.log("=".repeat(78));
  console.log(`SESSION: ${session.label} | seed=${session.header.seed} | ${sessionStatus(metrics)}`);
  const spdStr = Object.entries(metrics.speedSec)
    .sort((first, second) => Number(first[0]) - Number(second[0]))
    .map(([speed, seconds]) => `${speed}x:${fmt((seconds / Math.max(1, metrics.endReal)) * 100, 0)}%`)
    .join(" ");
  console.log(
    `Time: game=${fmt(metrics.durGame, 1)}h (${fmt(metrics.durGame / 24, 2)}d) | real=${fmt(metrics.durRealMin, 1)}m (phase=${fmt(metrics.phaseMin, 1)}m vs target ${metrics.phaseTarget ?? "-"}m) | nom=${fmt(metrics.durNomMin, 1)}m (${fmt(metrics.avgSpeed, 2)}x) | speeds: ${spdStr}`,
  );
  console.log(
    `Milestones (h): Smelter=${fmt(metrics.smelterH, 1)} | AGH=${fmt(metrics.aghH, 1)} | HQ2=${fmt(metrics.hq2H, 1)} | Phase2=${fmt(metrics.phase2H, 1)} | 20 Fe=${fmt(metrics.iron20H, 1)} | 60 Fe=${fmt(metrics.iron60H, 1)} | 24 Coal=${fmt(metrics.coal24H, 1)}`,
  );

  const bnStr = Object.entries(metrics.bnShare)
    .sort((first, second) => second[1] - first[1])
    .map(([resource, share]) => `${resource}=${fmt(share * 100, 0)}%`)
    .join(", ");
  const bnRawStr = Object.entries(metrics.bnMissing)
    .sort((first, second) => second[1] - first[1])
    .map(([resource, share]) => `${resource}=${fmt(share * 100, 0)}%`)
    .join(", ");
  console.log(`Bottlenecks (beer-weighted: ${bnStr || "-"}) | missing in samples: ${bnRawStr || "-"}`);

  console.log("\n[Goals: unlocked -> affordable -> done (game h)]");
  for (const goal of metrics.goals) {
    if (goal.done === null && !["smelter", "agh", "hq2", "market", "brewery"].includes(goal.goal)) continue;
    const waitRes = goal.affordable !== null && goal.unlocked !== null ? goal.affordable - goal.unlocked : null;
    const delay = goal.done !== null && goal.affordable !== null ? goal.done - goal.affordable : null;
    console.log(
      `  ${goal.goal.padEnd(18)} unl=${fmt(goal.unlocked, 1).padStart(5)} | aff=${fmt(goal.affordable, 1).padStart(5)} | done=${fmt(goal.done, 1).padStart(5)} | waitRes=${fmt(waitRes, 1).padStart(5)} | playerDelay=${fmt(delay, 1).padStart(5)}`,
    );
  }

  console.log("\n[Ball Efficiency (Q1 -> Q4)]");
  const all = metrics.ballsAll;
  console.log(
    `  ALL (n=${all.count}): avgFl=${fmt(all.avgFlight, 0)}s | beer/s=${fmt(all.beerPerSec, 3)} | blk/s=${fmt(all.blkPerSec, 2)} | s/hit=${fmt(all.secPerHit, 2)} | s/touch=${fmt(all.secPerTouch, 2)} | ROI=${fmt(all.roi, 2)}x | 0-Fe=${fmt(all.zeroIronPct, 0)}%`,
  );
  metrics.quartiles.forEach((quartile, idx) => {
    console.log(
      `  Q${idx + 1} (n=${String(quartile.count).padStart(2)}, ${fmt(quartile.fromH, 0).padStart(2)}-${fmt(quartile.toH, 0).padStart(3)}h): beer/s=${fmt(quartile.beerPerSec, 3)} | blk/s=${fmt(quartile.blkPerSec, 2)} | s/hit=${fmt(quartile.secPerHit, 2)} | near=${fmt(quartile.nearBlk, 1)}t | 1st=${fmt(quartile.firstHit, 1)}s | gap=${fmt(quartile.avgMaxGap, 0)}s | ROI=${fmt(quartile.roi, 2)}x | 0-Fe=${fmt(quartile.zeroIronPct, 0)}%`,
    );
  });

  console.log("\n[Dwarf Classes ROI (wage only vs wage+hire)]");
  for (const row of metrics.classReturns) {
    const totalCost = row.wageCost + row.hireCost;
    console.log(
      `  ${row.class.padEnd(10)} shifts=${String(row.shifts).padStart(3)} | blk/s=${fmt(row.blocks / Math.max(1, row.flight), 2)} | wage=${fmt(row.wageCost, 1)} hire=${fmt(row.hireCost, 1)} | val=${fmt(row.value, 1)} | ROI(wage)=${fmt(row.value / Math.max(0.01, row.wageCost), 2)}x | ROI(all)=${fmt(row.value / Math.max(0.01, totalCost), 2)}x`,
    );
  }

  console.log("\n[Beer Economy]");
  const flowStr = Object.entries(metrics.beerByFlow)
    .map(([flow, amount]) => `${flow}:${amount >= 0 ? "+" : ""}${fmt(amount, 0)}`)
    .join(" | ");
  console.log(`  Flows: ${flowStr}`);
  const daysLeftStr = metrics.daysNoSub === null ? "grows" : `${fmt(metrics.daysNoSub, 1)}d`;
  console.log(
    `  Net=${fmt(metrics.beerNet, 0)} | Without subsidy=${fmt(metrics.beerNoSub, 0)} | Stock min=${fmt(metrics.minBeer, 0)} (at ${fmt(metrics.minBeerH, 1)}h), max=${fmt(metrics.maxBeer, 0)}, end=${fmt(metrics.endBeer, 0)} | Days left w/o subsidy=${daysLeftStr}`,
  );
  for (const dayRow of metrics.beerDays) {
    const groups = dayRow.groups;
    console.log(
      `  Day ${dayRow.day}: sub=${fmt(groups.subsidy, 1).padStart(5)} stone=${fmt(groups.stone, 1).padStart(5)} rew=${fmt(groups.rewards, 1).padStart(5)} | wage=${fmt(groups.wages, 1).padStart(6)} hire=${fmt(groups.hires, 1).padStart(5)} res=${fmt(groups.research, 1).padStart(5)} bld=${fmt(groups.building, 1).padStart(5)} | net=${fmt(dayRow.net, 1).padStart(6)} | noSub=${fmt(dayRow.withoutSubsidy, 1).padStart(6)} | end=${fmt(dayRow.endBeer, 1).padStart(5)}`,
    );
  }

  console.log("\n[Resources & Dead Stocks]");
  for (const row of metrics.resUse) {
    const deadTag = row.income > 0 && row.spent === 0 ? " [DEAD STOCK]" : "";
    console.log(
      `  ${row.resource.padEnd(13)} start=${fmt(row.start, 0).padStart(4)} | in=${fmt(row.income, 0).padStart(5)} | out=${fmt(row.spent, 0).padStart(5)} | end=${fmt(row.end, 0).padStart(5)}${deadTag}`,
    );
  }
  console.log("[Zone Depletion]");
  for (const row of metrics.zoneUse) {
    console.log(
      `  ${row.block.padEnd(11)} start=${String(row.start).padStart(5)} | mined=${String(row.mined).padStart(5)} (${fmt(row.pct, 1).padStart(4)}%) | share of ball blocks=${fmt(row.ballShare, 1)}%`,
    );
  }

  if (metrics.researchReturns.length > 0) {
    console.log("\n[AGH Research (mined beer/h: 2h before -> 2h after)]");
    for (const row of metrics.researchReturns) {
      console.log(`  @${fmt(row.atH, 1).padStart(4)}h ${row.upgrade.padEnd(18)} ${fmt(row.before, 1)} -> ${fmt(row.after, 1)} beer/h`);
    }
  }
  if (metrics.bodies.length > 0 || metrics.buildSpend.palisade || metrics.buildSpend.metalPalisade) {
    console.log("\n[Bodies / Palisades]");
    for (const body of metrics.bodies) {
      console.log(`  ${body.kind.padEnd(16)} hits=${body.hits} | blocksAfter=${body.blocks} | val=${fmt(body.value, 1)} beer`);
    }
    const palisadeSpend = (metrics.buildSpend.palisade ?? 0) + (metrics.buildSpend.metalPalisade ?? 0);
    if (palisadeSpend > 0) console.log(`  Total palisade build spend: ${fmt(palisadeSpend, 1)} beer`);
  }

  if (metrics.smelter.sum > 0) {
    const smelterStr = Object.entries(metrics.smelter.shares)
      .map(([state, pct]) => `${state}=${fmt(pct, 1)}%`)
      .join(", ");
    console.log(`\n[Smelter] (${fmt(metrics.smelter.sum, 0)}s): ${smelterStr}`);
  }
  if (metrics.stations.length > 0) {
    console.log("[Stations]");
    for (const station of metrics.stations) {
      const stationStr = Object.entries(station.shares)
        .map(([state, pct]) => `${state}=${fmt(pct, 0)}%`)
        .join(", ");
      console.log(`  ${station.name.padEnd(12)} (${fmt(station.sum, 0).padStart(4)}s): ${stationStr}`);
    }
  }

  console.log(
    `\n[Tempo] decisions=${metrics.decCount} (${fmt(metrics.decCount / Math.max(0.1, metrics.durGame), 1)}/game-h) | quiet>=${METRICS.quietHours}h: ${metrics.quiet.length} stretches`,
  );
  if (metrics.quiet.length > 0) {
    const top = metrics.quiet
      .slice(0, 3)
      .map((stretch) => `${fmt(stretch.hours, 1)}h (${fmt(stretch.nomSec / 60, 1)}m nom @${fmt(stretch.fromH, 0)}-${fmt(stretch.toH, 0)}h)`)
      .join(" | ");
    console.log(`  Longest quiet: ${top}`);
  }
  console.log("");
}

function balanceVerdict(supply: number[], required: number): string {
  if (required <= 0) return "unneeded";
  if (Math.min(...supply) < required) return "BLOCKED";
  if (median(supply) / required > METRICS.plenty) return "plenty";
  return "ok";
}

function printBalanceReports(balanceFiles: string[]) {
  if (balanceFiles.length === 0) return;
  console.log("=== PHASE BALANCE REPORTS (balance-*.json) ===");
  for (const filePath of balanceFiles) {
    const report = JSON.parse(fs.readFileSync(filePath, "utf8")) as BalanceReport;
    console.log(`\nReport: ${path.basename(filePath)} | phase=${report.phase} | seeds=${report.seeds.length}`);
    for (const [resource, data] of Object.entries(report.resources)) {
      const med = median(data.supply);
      const min = Math.min(...data.supply);
      const verdict = balanceVerdict(data.supply, data.required);
      console.log(
        `  ${resource.padEnd(12)} min=${fmt(min, 0).padStart(5)} med=${fmt(med, 0).padStart(5)} req=${fmt(data.required, 0).padStart(5)} -> ${verdict}`,
      );
    }
    const beer = report.beer;
    console.log(
      `  Beer: start=${beer.start} sub=${beer.subsidy} rew=${beer.reward} stoneSale=${fmt(beer.stoneSale, 0)} vs req=${beer.required} (${beer.days}d)`,
    );
  }
  console.log("");
}

function main() {
  const args = process.argv.slice(2);
  let summaryOnly = false;
  let lastN: number | null = null;
  const explicitFiles: string[] = [];

  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--summary") summaryOnly = true;
    else if (args[index] === "--last" && args[index + 1]) {
      lastN = Number(args[++index]);
    } else if (args[index] === "--help" || args[index] === "-h") {
      console.log("Usage: node scripts/analyzeRecords.mts [--summary] [--last N] [file1.jsonl ...]");
      process.exit(0);
    } else {
      explicitFiles.push(args[index]);
    }
  }

  let sessionFiles: string[];
  if (explicitFiles.length > 0) {
    sessionFiles = explicitFiles.map((file) => (fs.existsSync(file) ? file : path.join(RECORDS_DIR, file)));
  } else {
    sessionFiles = fs
      .readdirSync(RECORDS_DIR)
      .filter((file) => file.endsWith(".jsonl"))
      .sort()
      .map((file) => path.join(RECORDS_DIR, file));
    if (lastN !== null && lastN > 0) sessionFiles = sessionFiles.slice(-lastN);
  }

  const sessions = sessionFiles.map(parseSession).filter((session): session is Session => session !== null);
  if (sessions.length === 0) {
    console.log("No session .jsonl files found.");
    process.exit(0);
  }

  const metricsList = sessions.map(computeSessionMetrics);
  printBalanceDiffs(metricsList);
  printSummaryTable(metricsList);

  if (!summaryOnly) {
    for (const metrics of metricsList) printSessionDetails(metrics);
  }

  if (explicitFiles.length === 0) {
    const balanceFiles = fs
      .readdirSync(RECORDS_DIR)
      .filter((file) => file.startsWith("balance-") && file.endsWith(".json"))
      .sort()
      .map((file) => path.join(RECORDS_DIR, file));
    printBalanceReports(balanceFiles);
  }
}

main();
