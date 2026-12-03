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
} from "@/core/debugger/modules/record/report";

// every number the Sessions tab shows is worked out here from the raw lines, so a new
// metric works on old recordings too (.plans/sesje-w-profilerze.md)
export const METRICS = {
  // x units per bucket of the per-ball charts
  bucket: { game: 2, nominal: 1.5 },
  // game hours of income a goal's cost in hours is measured against
  rateHours: 4,
  // game hours before and after a research its income is compared over
  researchHours: 2,
  // game hours without a decision that count as a quiet stretch
  quietHours: 1.5,
  // fazy.md: the length each phase aims at, nominal minutes
  phaseMinutes: { phase1: 30 } as Record<string, number>,
  // supply over need above this: too much to make any choice
  plenty: 4,
  // the decisions among the events, the rest happen on their own
  decisions: ["shot", "pay", "shipmentSet", "smelterOrdered", "smelterCancelled", "researched"],
  milestones: ["built", "hqUpgraded", "researched", "phase"],
};

export type Axis = "game" | "nominal";

export interface Point {
  x: number;
  y: number;
}

export interface Marker {
  x: number;
  label: string;
}

export interface Band {
  from: number;
  to: number;
  label: string;
}

export interface Session {
  name: string;
  label: string;
  header: RecordHeader;
  samples: RecordSample[];
  balls: RecordBall[];
  events: RecordEvent[];
  summary: RecordSummary | null;
  aborted: string | null;
}

export function parseSession(name: string, text: string): Session | null {
  let header: RecordHeader | null = null;
  const session = {
    samples: [] as RecordSample[],
    balls: [] as RecordBall[],
    events: [] as RecordEvent[],
    summary: null as RecordSummary | null,
    aborted: null as string | null,
  };
  for (const raw of text.split("\n")) {
    if (raw.trim() === "") continue;
    const line = JSON.parse(raw) as RecordLine;
    if (line.kind === "header") header = line;
    else if (line.kind === "sample") session.samples.push(line);
    else if (line.kind === "ball") session.balls.push(line);
    else if (line.kind === "event") session.events.push(line);
    else if (line.kind === "summary") session.summary = line;
    else session.aborted = line.reason;
  }
  if (header === null) return null;
  return { name: name, label: header.note || name.replace(/\.jsonl$/, ""), header: header, ...session };
}

export function xOf(session: Session, time: RecordTimes, axis: Axis) {
  if (axis === "game") return time.game - session.header.time.game;
  return time.nominal / 60;
}

export function axisLabel(axis: Axis) {
  return axis === "game" ? "game hours" : "minutes at speed 1";
}

export function lastTime(session: Session): RecordTimes {
  return session.summary?.time ?? session.samples[session.samples.length - 1]?.time ?? session.header.time;
}

// --- worth ---------------------------------------------------------------------------------

// beer for a kg: stone at the HQ's shipment rate, the rest at the market's selling price
export function pricesOf(balance: RecordBalance): RecordAmounts {
  const prices: RecordAmounts = { beer: 1 };
  for (const [resource, good] of Object.entries(balance.market)) prices[resource] = good.sell / good.pack;
  prices.stone = balance.shipment.beer / balance.shipment.stone;
  return prices;
}

export function worth(amounts: RecordAmounts, prices: RecordAmounts) {
  let total = 0;
  for (const [resource, amount] of Object.entries(amounts)) total += amount * (prices[resource] ?? 0);
  return total;
}

// the old recordings have one hire cost for every class
export function hireCostOf(balance: RecordBalance, dwarfClass: string): RecordAmounts {
  return balance.hireCosts?.[dwarfClass] ?? balance.hireCost ?? {};
}

export function yieldOf(mined: RecordAmounts, balance: RecordBalance): RecordAmounts {
  const total: RecordAmounts = {};
  for (const [block, count] of Object.entries(mined))
    for (const [resource, amount] of Object.entries(balance.drops[block] ?? {}))
      total[resource] = (total[resource] ?? 0) + count * amount;
  return total;
}

// smelted goods spelled out in what the mine gives: the recipe's input and the furnace's coal
export function mineCost(cost: RecordAmounts, balance: RecordBalance): RecordAmounts {
  const result: RecordAmounts = {};
  const add = (resource: string, amount: number) => (result[resource] = (result[resource] ?? 0) + amount);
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

function addAmounts(target: RecordAmounts, source: RecordAmounts, scale = 1) {
  for (const [resource, amount] of Object.entries(source)) target[resource] = (target[resource] ?? 0) + amount * scale;
}

// --- stock ---------------------------------------------------------------------------------

export function resourcesOf(sessions: Session[]) {
  const names = new Set<string>();
  for (const session of sessions) for (const name of Object.keys(session.header.stock)) names.add(name);
  return [...names];
}

export function stockSeries(session: Session, resource: string, axis: Axis): Point[] {
  const points = [{ x: xOf(session, session.header.time, axis), y: session.header.stock[resource] ?? 0 }];
  for (const sample of session.samples) points.push({ x: xOf(session, sample.time, axis), y: sample.stock[resource] ?? 0 });
  return points;
}

// --- milestones ----------------------------------------------------------------------------

export function milestones(session: Session, axis: Axis): Marker[] {
  return session.events
    .filter((event) => METRICS.milestones.includes(event.type))
    .map((event) => ({ x: xOf(session, event.time, axis), label: milestoneLabel(event) }));
}

function milestoneLabel(event: RecordEvent) {
  const data = event.data;
  if (event.type === "built") return `${data.building}`;
  if (event.type === "hqUpgraded") return `HQ ${data.level}`;
  if (event.type === "researched") return `${data.upgrade} ${data.level}`;
  return `${data.phase}`;
}

// --- ball efficiency -----------------------------------------------------------------------

export type EfficiencyMetric = "yield" | "perHit" | "perTouch" | "nearest" | "firstHit";

// perHit: flight per block damaged or broken; perTouch: flight per touch of rock at all, bounces off
// rock it cannot break included, so it grows with the open space the ball crosses
export const EFFICIENCY: Record<EfficiencyMetric, { title: string; unit: string }> = {
  yield: { title: "yield per flight second", unit: "beer/s" },
  perHit: { title: "seconds per hit", unit: "s" },
  perTouch: { title: "seconds between rock touches", unit: "s" },
  nearest: { title: "nearest block at launch", unit: "tiles" },
  firstHit: { title: "time to first hit", unit: "s" },
};

export function efficiencySeries(session: Session, metric: EfficiencyMetric, axis: Axis): Point[] {
  const size = METRICS.bucket[axis];
  const prices = pricesOf(session.header.balance);
  const buckets = new Map<number, { value: number; weight: number }>();
  for (const ball of session.balls) {
    if (ball.unfinished) continue;
    const time = metric === "nearest" ? ball.launched : ball.landed;
    const bucket = Math.floor(xOf(session, time, axis) / size);
    const entry = buckets.get(bucket) ?? { value: 0, weight: 0 };
    buckets.set(bucket, entry);
    if (metric === "yield") {
      entry.value += worth(yieldOf(ball.mined, session.header.balance), prices);
      entry.weight += ball.flight;
    } else if (metric === "perHit") {
      entry.value += ball.flight;
      entry.weight += hitsOf(ball);
    } else if (metric === "perTouch") {
      entry.value += ball.flight;
      entry.weight += hitsOf(ball) + ball.deflected;
    } else if (metric === "nearest" && ball.nearestBlock !== null) {
      entry.value += ball.nearestBlock;
      entry.weight++;
    } else if (metric === "firstHit" && ball.firstHit !== null) {
      entry.value += ball.firstHit.seconds;
      entry.weight++;
    }
  }
  return [...buckets]
    .filter(([, entry]) => entry.weight > 0)
    .sort(([first], [second]) => first - second)
    .map(([bucket, entry]) => ({ x: (bucket + 0.5) * size, y: entry.value / entry.weight }));
}

function hitsOf(ball: RecordBall) {
  let mined = 0;
  for (const count of Object.values(ball.mined)) mined += count;
  return ball.damaged + mined;
}

// --- beer ----------------------------------------------------------------------------------

export const BEER_GROUPS = ["subsidy", "stone", "market", "rewards", "wages", "hires", "research", "building", "other"] as const;
export type BeerGroup = (typeof BEER_GROUPS)[number];

const BEER_GROUP_OF: Record<string, BeerGroup> = {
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
};

export interface BeerDay {
  day: number;
  groups: Record<BeerGroup, number>;
  net: number;
  withoutSubsidy: number;
}

export function beerDays(session: Session): BeerDay[] {
  const days = new Map<number, BeerDay>();
  for (const sample of session.samples) {
    const day = Math.floor(sample.time.game / 24) + 1;
    let entry = days.get(day);
    if (!entry) {
      entry = { day: day, groups: Object.fromEntries(BEER_GROUPS.map((group) => [group, 0])) as Record<BeerGroup, number>, net: 0, withoutSubsidy: 0 };
      days.set(day, entry);
    }
    for (const [flow, amounts] of Object.entries(sample.flows)) {
      const beer = amounts.beer ?? 0;
      if (beer === 0) continue;
      entry.groups[BEER_GROUP_OF[flow] ?? "other"] += beer;
      entry.net += beer;
      if (BEER_GROUP_OF[flow] !== "subsidy") entry.withoutSubsidy += beer;
    }
  }
  return [...days.values()].sort((first, second) => first.day - second.day);
}

// days the stock would last without the subsidy at the last day's pace, null when it grows anyway
export function daysWithoutSubsidy(session: Session) {
  const days = beerDays(session);
  const last = days[days.length - 1];
  if (!last || last.withoutSubsidy >= 0) return null;
  const stock = session.samples[session.samples.length - 1]?.stock.beer ?? session.header.stock.beer ?? 0;
  return stock / -last.withoutSubsidy;
}

// --- goals ---------------------------------------------------------------------------------

export interface GoalMoments {
  goal: string;
  unlocked: number | null;
  affordable: number | null;
  done: number | null;
}

export function goalMoments(session: Session, axis: Axis): GoalMoments[] {
  const goals = new Map<string, GoalMoments>();
  for (const event of session.events) {
    if (event.type !== "goal") continue;
    const name = String(event.data.goal);
    if (isRepeatable(session.header.balance, name)) continue;
    const moments = goals.get(name) ?? { goal: name, unlocked: null, affordable: null, done: null };
    goals.set(name, moments);
    const x = xOf(session, event.time, axis);
    const state = event.data.state;
    if (state === "unlocked" || state === "affordable" || state === "done") moments.unlocked ??= x;
    if (state === "affordable" || state === "done") moments.affordable ??= x;
    if (state === "done") moments.done ??= x;
  }
  return [...goals.values()].filter((moments) => moments.unlocked !== null);
}

function isRepeatable(balance: RecordBalance, goal: string) {
  const build = balance.build[goal];
  return build !== undefined && build.building === null;
}

export function goalCost(balance: RecordBalance, goal: string): RecordAmounts {
  const hq = /^hq(\d+)$/.exec(goal);
  if (hq) return balance.hqLevels.find((level) => level.level === Number(hq[1]))?.cost ?? {};
  return balance.build[goal]?.cost ?? {};
}

// all the open goals of the phase's directive lack together
export function directiveMissing(sample: RecordSample) {
  const total: RecordAmounts = {};
  for (const missing of Object.values(sample.phaseGoals)) addAmounts(total, missing);
  return total;
}

export function bottleneckOf(missing: RecordAmounts, prices: RecordAmounts, balance: RecordBalance) {
  let best: string | null = null;
  let bestWorth = 0;
  for (const [resource, amount] of Object.entries(missing)) {
    const value = worth(mineCost({ [resource]: amount }, balance), prices) || amount;
    if (value > bestWorth) {
      best = resource;
      bestWorth = value;
    }
  }
  return best;
}

export interface Bottlenecks {
  bands: (Band & { resource: string })[];
  share: Record<string, number>;
}

export function bottlenecks(session: Session, axis: Axis): Bottlenecks {
  const balance = session.header.balance;
  const prices = pricesOf(balance);
  const bands: (Band & { resource: string })[] = [];
  const share: Record<string, number> = {};
  let previous = session.header.time;
  let total = 0;
  for (const sample of session.samples) {
    const open = Object.keys(sample.phaseGoals).length > 0;
    const resource = open ? (bottleneckOf(directiveMissing(sample), prices, balance) ?? "nothing") : null;
    const span = sample.time.game - previous.game;
    if (resource !== null) {
      share[resource] = (share[resource] ?? 0) + span;
      total += span;
    }
    if (resource !== null && resource !== "nothing") {
      const from = xOf(session, previous, axis);
      const to = xOf(session, sample.time, axis);
      const last = bands[bands.length - 1];
      if (last && last.resource === resource && last.to === from) last.to = to;
      else bands.push({ from: from, to: to, resource: resource, label: `${resource} short for the directive` });
    }
    previous = sample.time;
  }
  for (const resource of Object.keys(share)) share[resource] = total > 0 ? share[resource] / total : 0;
  return { bands: bands, share: share };
}

// income of the last METRICS.rateHours before a sample, debug left out, and the game hours it covers
function recentIncome(session: Session, index: number) {
  const sample = session.samples[index];
  const income: RecordAmounts = {};
  let span = 0;
  for (let back = index; back >= 0; back--) {
    const older = session.samples[back];
    if (sample.time.game - older.time.game > METRICS.rateHours) break;
    for (const [flow, amounts] of Object.entries(older.flows)) {
      if (flow === "debug") continue;
      for (const [resource, amount] of Object.entries(amounts)) if (amount > 0) income[resource] = (income[resource] ?? 0) + amount;
    }
    span = sample.time.game - (session.samples[back - 1]?.time.game ?? session.header.time.game);
  }
  return { income: income, span: span };
}

// per directive goal: game hours until it is affordable at the recent income, 0 once it is; a
// smelted good nobody makes yet is waited for through its recipe's inputs, less what is in stock
export function goalHours(session: Session, axis: Axis): Map<string, Point[]> {
  const balance = session.header.balance;
  const lines = new Map<string, Point[]>();
  session.samples.forEach((sample, index) => {
    const recent = recentIncome(session, index);
    if (recent.span <= 0) return;
    for (const [goal, missing] of Object.entries(sample.phaseGoals)) {
      let longest = 0;
      for (const [resource, amount] of Object.entries(missing))
        longest = Math.max(longest, hoursFor(resource, amount, recent.income, recent.span, sample.stock, balance));
      if (!Number.isFinite(longest)) continue;
      const points = lines.get(goal) ?? [];
      lines.set(goal, points);
      points.push({ x: xOf(session, sample.time, axis), y: longest });
    }
  });
  return lines;
}

function hoursFor(resource: string, amount: number, income: RecordAmounts, span: number, stock: RecordAmounts, balance: RecordBalance) {
  const perHour = (income[resource] ?? 0) / span;
  if (perHour > 0) return amount / perHour;
  const raw = mineCost({ [resource]: amount }, balance);
  if (raw[resource] !== undefined) return Infinity;
  let longest = 0;
  for (const [input, need] of Object.entries(raw)) {
    const short = Math.max(0, need - (stock[input] ?? 0));
    if (short === 0) continue;
    const inputPerHour = (income[input] ?? 0) / span;
    longest = Math.max(longest, inputPerHour > 0 ? short / inputPerHour : Infinity);
  }
  return longest;
}

// --- tempo ---------------------------------------------------------------------------------

export function decisions(session: Session) {
  return session.events.filter((event) => METRICS.decisions.includes(event.type));
}

export function decisionsPerHour(session: Session, axis: Axis): Point[] {
  const size = METRICS.bucket[axis];
  const counts = new Map<number, number>();
  for (const event of decisions(session)) {
    const bucket = Math.floor(xOf(session, event.time, axis) / size);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  const end = Math.floor(xOf(session, lastTime(session), axis) / size);
  const gameHoursPerBucket = axis === "game" ? size : (size * 60) / session.header.balance.hourLength;
  const points: Point[] = [];
  for (let bucket = 0; bucket <= end; bucket++)
    points.push({ x: (bucket + 0.5) * size, y: (counts.get(bucket) ?? 0) / gameHoursPerBucket });
  return points;
}

export function quietStretches(session: Session, axis: Axis): (Band & { hours: number })[] {
  const times = [session.header.time, ...decisions(session).map((event) => event.time), lastTime(session)];
  const bands: (Band & { hours: number })[] = [];
  for (let index = 1; index < times.length; index++) {
    const hours = times[index].game - times[index - 1].game;
    if (hours < METRICS.quietHours) continue;
    bands.push({
      from: xOf(session, times[index - 1], axis),
      to: xOf(session, times[index], axis),
      hours: hours,
      label: `${hours.toFixed(1)} game h without a decision`,
    });
  }
  return bands;
}

export function goalsOpenSeries(session: Session, axis: Axis): Point[] {
  return session.samples.map((sample) => ({ x: xOf(session, sample.time, axis), y: sample.goalsOpen }));
}

export interface PhaseLength {
  phase: string;
  minutes: number;
  reached: boolean;
  target: number | null;
}

export function phaseLength(session: Session): PhaseLength {
  const phase = session.header.phase;
  const next = session.events.find((event) => event.type === "phase" && event.data.phase !== phase);
  const time = next?.time ?? lastTime(session);
  return { phase: phase, minutes: time.nominal / 60, reached: next !== undefined, target: METRICS.phaseMinutes[phase] ?? null };
}

// --- investments ---------------------------------------------------------------------------

export interface ClassReturn {
  class: string;
  shifts: number;
  hours: number;
  cost: number;
  value: number;
}

export function classReturns(session: Session): ClassReturn[] {
  const balance = session.header.balance;
  const prices = pricesOf(balance);
  const rows = new Map<string, ClassReturn>();
  for (const ball of session.balls) {
    if (ball.unfinished) continue;
    const row = rows.get(ball.class) ?? { class: ball.class, shifts: 0, hours: 0, cost: 0, value: 0 };
    rows.set(ball.class, row);
    row.shifts++;
    row.hours += ball.hours;
    row.cost += ball.wage;
    row.value += worth(yieldOf(ball.mined, balance), prices);
  }
  for (const event of session.events) {
    if (event.type !== "enlisted") continue;
    const row = rows.get(String(event.data.class));
    if (row) row.cost += worth(hireCostOf(balance, row.class), prices);
  }
  return [...rows.values()];
}

export interface ResearchReturn {
  upgrade: string;
  before: number;
  after: number;
}

export function researchReturns(session: Session): ResearchReturn[] {
  const prices = pricesOf(session.header.balance);
  const incomeBetween = (from: number, to: number) => {
    let value = 0;
    for (const sample of session.samples)
      if (sample.time.game > from && sample.time.game <= to) value += worth(sample.flows.mined ?? {}, prices);
    return value / METRICS.researchHours;
  };
  return session.events
    .filter((event) => event.type === "researched")
    .map((event) => ({
      upgrade: `${event.data.upgrade} ${event.data.level}`,
      before: incomeBetween(event.time.game - METRICS.researchHours, event.time.game),
      after: incomeBetween(event.time.game, event.time.game + METRICS.researchHours),
    }));
}

export interface BodyReturn {
  kind: string;
  hits: number;
  blocks: number;
  value: number;
}

export function bodyReturns(session: Session): BodyReturn[] {
  const balance = session.header.balance;
  const prices = pricesOf(balance);
  const rows = new Map<string, BodyReturn>();
  for (const ball of session.balls) {
    const kinds = Object.keys(ball.bodyHits);
    for (const kind of kinds) {
      const row = rows.get(kind) ?? { kind: kind, hits: 0, blocks: 0, value: 0 };
      rows.set(kind, row);
      row.hits += ball.bodyHits[kind];
    }
    // a ball's blocks after a bounce go to the body it hit most
    const main = kinds.sort((first, second) => ball.bodyHits[second] - ball.bodyHits[first])[0];
    if (main === undefined) continue;
    const row = rows.get(main)!;
    for (const count of Object.values(ball.minedAfterBody)) row.blocks += count;
    row.value += worth(yieldOf(ball.minedAfterBody, balance), prices);
  }
  return [...rows.values()];
}

// beer paid for building the elements, by element
export function buildSpending(session: Session) {
  const prices = pricesOf(session.header.balance);
  const spent: RecordAmounts = {};
  for (const event of session.events) {
    if (event.type !== "pay" || event.data.flow !== "build") continue;
    const what = String(event.data.what);
    spent[what] = (spent[what] ?? 0) - worth(event.data.amounts as RecordAmounts, prices);
  }
  return spent;
}

export function stateShares(seconds: RecordAmounts[]) {
  const total: RecordAmounts = {};
  for (const entry of seconds) addAmounts(total, entry);
  const sum = Object.values(total).reduce((first, second) => first + second, 0);
  const shares: RecordAmounts = {};
  for (const [state, value] of Object.entries(total)) shares[state] = sum > 0 ? value / sum : 0;
  return shares;
}

export function smelterShares(session: Session) {
  return stateShares(session.samples.flatMap((sample) => (sample.smelter ? [sample.smelter] : [])));
}

export function stationShares(session: Session) {
  const stations = new Map<string, RecordAmounts[]>();
  for (const sample of session.samples)
    for (const [station, seconds] of Object.entries(sample.stations)) {
      const list = stations.get(station) ?? [];
      stations.set(station, list);
      list.push(seconds);
    }
  return [...stations].map(([station, list]) => ({ station: station, shares: stateShares(list) }));
}

// --- stocks --------------------------------------------------------------------------------

export interface ResourceUse {
  resource: string;
  income: number;
  spent: number;
  end: number;
}

export function resourceUse(session: Session): ResourceUse[] {
  const rows = new Map<string, ResourceUse>();
  for (const sample of session.samples)
    for (const [flow, amounts] of Object.entries(sample.flows)) {
      if (flow === "debug") continue;
      for (const [resource, amount] of Object.entries(amounts)) {
        const row = rows.get(resource) ?? { resource: resource, income: 0, spent: 0, end: 0 };
        rows.set(resource, row);
        if (amount > 0) row.income += amount;
        else row.spent -= amount;
      }
    }
  const end = session.samples[session.samples.length - 1]?.stock ?? session.header.stock;
  for (const row of rows.values()) row.end = end[row.resource] ?? 0;
  return [...rows.values()];
}

export interface ZoneUse {
  block: string;
  start: number;
  mined: number;
  share: number;
}

// what was broken out of the zone against what lay there, and each block's part of all yield
export function zoneUse(session: Session): ZoneUse[] {
  const start = session.header.zone;
  // after a phase change the samples count the next phase's zone
  const samePhase = session.samples.filter((sample) => sample.phase === session.header.phase);
  const end = samePhase[samePhase.length - 1]?.zone ?? start;
  const mined: RecordAmounts = {};
  for (const ball of session.balls) addAmounts(mined, ball.mined);
  const total = Object.values(mined).reduce((first, second) => first + second, 0);
  return Object.keys(start).map((block) => ({
    block: block,
    start: start[block],
    mined: start[block] - (end[block] ?? 0),
    share: total > 0 ? (mined[block] ?? 0) / total : 0,
  }));
}

// --- phase balance -------------------------------------------------------------------------

export function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export type BalanceVerdict = "blocked" | "plenty" | "ok" | "unneeded";

export function balanceVerdict(supply: number[], required: number): BalanceVerdict {
  if (required <= 0) return "unneeded";
  if (Math.min(...supply) < required) return "blocked";
  if (median(supply) / required > METRICS.plenty) return "plenty";
  return "ok";
}

// how many of an optional build the median surplus pays for, Infinity when it costs nothing mined
export function optionalFits(report: BalanceReport, cost: RecordAmounts) {
  let fits = Infinity;
  for (const [resource, amount] of Object.entries(cost)) {
    if (amount <= 0) continue;
    const entry = report.resources[resource];
    const surplus = entry ? median(entry.supply) - entry.required : 0;
    fits = Math.min(fits, Math.max(0, Math.floor(surplus / amount)));
  }
  return fits;
}
