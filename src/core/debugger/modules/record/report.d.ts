export interface RecordTimes {
  // game hours on the calendar
  game: number;
  // seconds the game ran, pauses left out
  real: number;
  // what the same play would take at time speed 1
  nominal: number;
}

// keyed by the enum names (stone, ironBars), so files stay readable and survive reordered enums
export type RecordAmounts = Record<string, number>;

export interface RecordBuilding {
  id: string;
  name: string;
}

export interface RecordDwarf {
  name: string;
  class: string;
  rank: string;
  wage: number;
}

export interface RecordBuildCost {
  title: string;
  cost: RecordAmounts;
  requires: string | null;
  // the camp building it puts up, null for the ones built again and again (rails, palisades)
  building: string | null;
}

export interface RecordHqLevel {
  level: number;
  cost: RecordAmounts;
  rewards: RecordAmounts;
  requires: string[];
}

export interface RecordRecipe {
  name: string;
  input: RecordAmounts;
  // expected per batch
  output: RecordAmounts;
  hours: number;
}

export interface RecordMarketGood {
  pack: number;
  sell: number;
  buy: number;
}

// the numbers the session was played on
export interface RecordBalance {
  hourLength: number;
  build: Record<string, RecordBuildCost>;
  hqLevels: RecordHqLevel[];
  subsidy: { beer: number; hour: number };
  shipment: { stone: number; beer: number; hour: number };
  // by class; the old recordings have one hireCost for all and no wages or research
  hireCosts?: Record<string, RecordAmounts>;
  hireCost?: RecordAmounts;
  wages?: Record<string, number>;
  // by upgrade and level (miner1, miningGear2)
  research?: Record<string, RecordAmounts>;
  // expected yield of one broken block
  drops: Record<string, RecordAmounts>;
  recipes: Record<string, RecordRecipe>;
  coalPerHour: number;
  market: Record<string, RecordMarketGood>;
  // the goals the phase's directive asks for
  phaseGoals: Record<string, string[]>;
}

export interface RecordHeader {
  kind: "header";
  version: 1;
  date: string;
  note: string;
  seed: number;
  phase: string;
  day: number;
  hour: number;
  speed: number;
  time: RecordTimes;
  stock: RecordAmounts;
  mineLevel: number;
  buildings: RecordBuilding[];
  dwarfs: RecordDwarf[];
  plans: string[];
  balance: RecordBalance;
  // blocks within reach in the phase's zone, by block
  zone: RecordAmounts;
}

export interface RecordSample {
  kind: "sample";
  time: RecordTimes;
  phase: string;
  stock: RecordAmounts;
  // since the last sample: flow -> resource -> change
  flows: Record<string, RecordAmounts>;
  // dwarfs by roster state
  dwarfs: RecordAmounts;
  zone: RecordAmounts;
  // since the last sample: station -> state -> seconds
  stations: Record<string, RecordAmounts>;
  // since the last sample: state -> seconds, null without a smelter
  smelter: RecordAmounts | null;
  // goals open and affordable, not done; the ones built again and again left out
  goalsOpen: number;
  // the phase's directive goals not done yet: goal -> what is missing ({} when affordable)
  phaseGoals: Record<string, RecordAmounts>;
}

export interface RecordFirstHit {
  seconds: number;
  tiles: number;
}

export interface RecordBall {
  kind: "ball";
  dwarf: string;
  class: string;
  rank: string;
  // the daily wage; bph in the old recordings
  dailyWage?: number;
  // game hours of the flight
  hours: number;
  // game hours of the shift ordered
  shiftHours: number;
  // the daily wage's share for the shift's hours; in the old recordings the shift's whole pay
  wage: number;
  // still flying when the recording ended: mined so far, landed is the end
  unfinished: boolean;
  beer: string | null;
  station: string;
  launcher: string;
  launched: RecordTimes;
  landed: RecordTimes;
  flight: number;
  // tiles from the launcher to the nearest block it can break, null when none is in range
  nearestBlock: number | null;
  firstHit: RecordFirstHit | null;
  // the longest flight without damaging or breaking a block, seconds
  longestGap: number;
  damaged: number;
  mined: RecordAmounts;
  deflected: number;
  // body kind -> bounces
  bodyHits: RecordAmounts;
  // blocks broken shortly after a bounce off a body, by block
  minedAfterBody: RecordAmounts;
}

export type RecordEventType =
  | "shot"
  | "pay"
  | "built"
  | "hqUpgraded"
  | "shipped"
  | "shipmentSet"
  | "smelterOrdered"
  | "smelterCancelled"
  | "researched"
  | "enlisted"
  | "dismissed"
  | "arrived"
  | "quest"
  | "phase"
  | "plan"
  | "biome"
  | "shaftDeepened"
  | "day"
  | "speed"
  | "pause"
  | "goal";

export type RecordGoalState = "locked" | "unlocked" | "affordable" | "done";

export interface RecordEvent {
  kind: "event";
  time: RecordTimes;
  type: RecordEventType;
  data: Record<string, unknown>;
}

export interface RecordSummary {
  kind: "summary";
  time: RecordTimes;
  stock: RecordAmounts;
  samples: number;
  balls: number;
  events: number;
}

// written by main when the game goes away mid-recording
export interface RecordAborted {
  kind: "aborted";
  reason: string;
}

export type RecordLine = RecordHeader | RecordSample | RecordBall | RecordEvent | RecordSummary | RecordAborted;

// one channel, so open, lines and close reach main in the order they were sent
export type RecordMessage =
  | { type: "open"; note: string }
  | { type: "line"; line: RecordLine }
  | { type: "close" }
  | { type: "balance"; report: BalanceReport };

export interface RecordState {
  recording: boolean;
  file: string | null;
  // Date.now() of the start
  since: number | null;
}

export interface RecordFileInfo {
  name: string;
  kind: "session" | "balance";
  size: number;
  modified: number;
}

export interface BalanceResource {
  // per seed
  supply: number[];
  required: number;
}

export interface BalanceOptional {
  name: string;
  // per unit, in resources from the mine
  cost: RecordAmounts;
  once: boolean;
}

export interface BalanceReport {
  kind: "balance";
  date: string;
  phase: string;
  seeds: number[];
  balance: RecordBalance;
  // per seed: block -> count
  zones: RecordAmounts[];
  // resource -> supply and need, in resources from the mine
  resources: Record<string, BalanceResource>;
  // the phase's directive in resources from the mine
  required: RecordAmounts;
  optional: BalanceOptional[];
  // beer is not mined: what the phase brings in against what its directive costs
  beer: { start: number; subsidy: number; reward: number; stoneSale: number; required: number; days: number };
}
