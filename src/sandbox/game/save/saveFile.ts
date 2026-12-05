import { ByteReader, ByteWriter, deflate, inflate } from "@axiom/bytes";
import { assert } from "@axiom/utils";
import type PragmaScene from "@pragma/scene";
import type PragmaActor from "@pragma/actor";
import { BackgroundsID } from "../content/backgrounds";
import { BlocksID } from "../content/blocks";
import { StoryEventID } from "../content/events/storyEvents";
import { PhaseID } from "../content/phases";
import { ResourcesID, type ResourceCost } from "../content/resources";
import { BuildingsID } from "../content/structures";
import { RecipeID } from "../content/smelter";
import { AghUpgradeID } from "../content/agh";
import { BuildElementID } from "../content/build";
import { MainTraitsID, TraitsID, WorkerTraitID } from "../content/traits";
import { BaseGearID, GearSlot, ItemID } from "../content/gear";
import { SpecialBeerID } from "../content/beers";
import { BuffID } from "../content/buffs";
import { LOADED_SAVE } from "../sceneData";
import type { SaveKind } from "../../../types/save";

// the enums whose ids go to a save: every save carries all their names, a load finds today's id by
// the name, so a new entry in the middle of an enum breaks no old save. Built lazily: the enums'
// modules import half the game, a top-level table could run before some of them are ready
function buildEnums() {
  return {
    resources: ResourcesID,
    blocks: BlocksID,
    backgrounds: BackgroundsID,
    story: StoryEventID,
    phases: PhaseID,
    buildings: BuildingsID,
    recipes: RecipeID,
    agh: AghUpgradeID,
    buildElements: BuildElementID,
    mainTraits: MainTraitsID,
    traits: TraitsID,
    workerTraits: WorkerTraitID,
    gear: BaseGearID,
    slots: GearSlot,
    items: ItemID,
    beers: SpecialBeerID,
    buffs: BuffID,
  };
}

let cachedEnums: ReturnType<typeof buildEnums> | undefined;

function saveEnums() {
  cachedEnums ??= buildEnums();
  return cachedEnums;
}

// magic: the file's first bytes, the extension says nothing
export const SAVE_FILE = {
  magic: "KRSN",
  version: 1,
};

export type SaveSectionTag =
  | "store"
  | "world"
  | "calendar"
  | "biomes"
  | "story"
  | "quests"
  | "player"
  | "phases"
  | "glossary"
  | "inbox"
  | "workforce"
  | "buffs"
  | "roster"
  | "buildings"
  | "rails"
  | "stations"
  | "structures"
  | "barriers"
  | "rides"
  | "projectiles"
  | "view";

export interface SaveSummary {
  kind: SaveKind;
  savedAt: number;
  seed: number;
  director: string;
  day: number;
  hour: number;
}

export interface SaveSection {
  tag: SaveSectionTag;
  // big and repetitive (the map): deflated
  packed?: boolean;
  write(out: SaveOut): void;
}

interface EnumTable {
  map: Map<number, number>;
  identity: boolean;
  maxSaved: number;
}

type SaveEnums = ReturnType<typeof buildEnums>;
type SaveEnumKey = keyof SaveEnums;
type Members<K extends SaveEnumKey> = Extract<SaveEnums[K][keyof SaveEnums[K]], number>;
// an enum with no entries yet (the special beers) still types its ids
type EnumValue<K extends SaveEnumKey> = [Members<K>] extends [never] ? number : Members<K>;
type EnumIds = Record<SaveEnumKey, EnumTable>;

export interface Saveable {
  save(out: SaveOut): void;
}

function enumKeys() {
  return Object.keys(saveEnums()) as SaveEnumKey[];
}

export class SaveOut extends ByteWriter {
  public enumId<K extends SaveEnumKey>(key: K, id: EnumValue<K>) {
    assert(typeof saveEnums()[key][id] === "string", `No ${key} id ${id} to save`);
    this.u16(id);
  }

  public bool(value: boolean) {
    this.u8(value ? 1 : 0);
  }

  public maybe<T>(value: T | undefined | null, write: (value: T) => void) {
    const present = value !== undefined && value !== null;
    this.bool(present);
    if (present) write(value);
  }

  public optional(value: number | undefined) {
    this.maybe(value, (number) => this.f64(number));
  }

  public list<T>(items: readonly T[] | ReadonlySet<T>, write: (item: T) => void) {
    this.varUint(Array.isArray(items) ? items.length : (items as ReadonlySet<T>).size);
    for (const item of items) write(item);
  }

  public map<K, V>(entries: ReadonlyMap<K, V>, write: (key: K, value: V) => void) {
    this.varUint(entries.size);
    for (const [key, value] of entries) write(key, value);
  }

  public box(box: Box) {
    this.i32(box.x);
    this.i32(box.y);
    this.i32(box.w);
    this.i32(box.h);
  }

  public point(point: Position2D) {
    this.f64(point.x);
    this.f64(point.y);
  }

  public pose(position: Position2D, rotation: number, flipX: boolean) {
    this.point(position);
    this.f64(rotation);
    this.bool(flipX);
  }

  public cost(cost: ResourceCost) {
    const entries = Object.entries(cost).filter(([, amount]) => amount !== undefined);
    this.list(entries, ([id, amount]) => {
      this.enumId("resources", Number(id) as ResourcesID);
      this.f64(amount as number);
    });
  }

  // an actor's own part, read back whole when the actor is made again, later than the rest
  public nested(write: (out: SaveOut) => void) {
    const inner = new SaveOut();
    write(inner);
    this.u32(inner.offset);
    this.array(new Uint8Array(inner.finish()));
  }
}

export class SaveIn extends ByteReader {
  constructor(
    buffer: ArrayBuffer | Uint8Array,
    private readonly ids: EnumIds,
  ) {
    super(buffer);
  }

  public enumId<K extends SaveEnumKey>(key: K): EnumValue<K> {
    return this.idOf(key, this.u16());
  }

  public tryEnumId<K extends SaveEnumKey>(key: K): EnumValue<K> | undefined {
    return this.tryIdOf(key, this.u16());
  }

  // for ids packed into something else (the type of a map tile)
  public idOf<K extends SaveEnumKey>(key: K, saved: number): EnumValue<K> {
    const id = this.ids[key].map.get(saved);
    assert(id !== undefined, `The save has ${key} id ${saved}, a name the game no longer knows`);
    return id as EnumValue<K>;
  }

  public tryIdOf<K extends SaveEnumKey>(key: K, saved: number): EnumValue<K> | undefined {
    return this.ids[key].map.get(saved) as EnumValue<K> | undefined;
  }

  public isIdentity(key: SaveEnumKey) {
    return this.ids[key].identity;
  }

  public remapTable(key: SaveEnumKey) {
    const entry = this.ids[key];
    const table = new Int32Array(entry.maxSaved + 1).fill(-1);
    for (const [saved, today] of entry.map) table[saved] = today;
    return table;
  }

  public bool() {
    return this.u8() === 1;
  }

  public maybe<T>(read: () => T): T | undefined {
    return this.bool() ? read() : undefined;
  }

  public optional() {
    return this.maybe(() => this.f64());
  }

  public readList<T>(read: () => T): T[] {
    const count = this.varUint();
    const result: T[] = [];
    for (let index = 0; index < count; index++) result.push(read());
    return result;
  }

  public readEach(read: () => void) {
    const count = this.varUint();
    for (let index = 0; index < count; index++) read();
  }

  public oneOf<const T extends readonly string[]>(allowed: T): T[number] {
    const value = this.string();
    assert(allowed.includes(value), `The save has unexpected value "${value}"`);
    return value as T[number];
  }

  public box(): Box {
    return { x: this.i32(), y: this.i32(), w: this.i32(), h: this.i32() };
  }

  public point(): Position2D {
    return { x: this.f64(), y: this.f64() };
  }

  public pose() {
    return { position: this.point(), rotation: this.f64(), flipX: this.bool() };
  }

  public cost(): ResourceCost {
    const cost: ResourceCost = {};
    this.readEach(() => {
      cost[this.enumId("resources")] = this.f64();
    });
    return cost;
  }

  public nested() {
    return new SaveIn(this.subarray(this.u32()), this.ids);
  }
}

export class LoadedSave {
  constructor(
    public readonly version: number,
    public readonly summary: SaveSummary,
    private readonly sections: ReadonlyMap<string, Uint8Array>,
    private readonly ids: EnumIds,
  ) {}

  public section(tag: SaveSectionTag) {
    const bytes = this.sections.get(tag);
    return bytes === undefined ? undefined : new SaveIn(bytes, this.ids);
  }

  // debug: the round trip compares sections byte by byte
  public get tags(): readonly string[] {
    return [...this.sections.keys()];
  }

  public bytesOf(tag: string) {
    return this.sections.get(tag);
  }
}

// a component made again from a save reads its part in awake, once it can reach the systems
export interface SavedProps {
  saved?: SaveIn;
}

// an actor's identity across a save: the uuid it was made with
export function uuidOf(actor: PragmaActor) {
  return actor.ID.description as string;
}

// the section of a loaded game, undefined in a new one
export function savedSection(scene: PragmaScene, tag: SaveSectionTag) {
  return scene.sharedData.get(LOADED_SAVE)?.section(tag);
}

// summary first: a list of saves reads only the file's head
export async function writeSave(summary: SaveSummary, sections: readonly SaveSection[]) {
  const out = new ByteWriter();
  for (const char of SAVE_FILE.magic) out.u8(char.charCodeAt(0));
  out.u16(SAVE_FILE.version);
  writeSummary(out, summary);
  writeEnums(out);
  for (const section of sections) {
    const body = new SaveOut();
    section.write(body);
    let bytes = new Uint8Array(body.finish());
    if (section.packed) bytes = await deflate(bytes);
    out.string(section.tag);
    out.u8(section.packed ? 1 : 0);
    out.u32(bytes.byteLength);
    out.array(bytes);
  }
  return new Uint8Array(out.finish());
}

// a section the game doesn't know is kept and never asked for
export async function readSave(bytes: Uint8Array) {
  const reader = new ByteReader(bytes);
  const start = readStart(reader);
  assert(start !== undefined, "Not a save file");
  assert(
    start.version <= SAVE_FILE.version,
    `The save is version ${start.version}, the game reads up to ${SAVE_FILE.version}`,
  );
  const ids = readEnums(reader);
  const sections = new Map<string, Uint8Array>();
  while (reader.remaining > 0) {
    const tag = reader.string();
    const packed = reader.u8() === 1;
    const raw = reader.subarray(reader.u32());
    sections.set(tag, packed ? await inflate(raw) : raw);
  }
  return new LoadedSave(start.version, start.summary, sections, ids);
}

// undefined for a file that isn't a save or is broken, the list shows it instead of failing
export function summaryOf(head: Uint8Array) {
  try {
    const start = readStart(new ByteReader(head));
    if (start === undefined || start.version > SAVE_FILE.version) return undefined;
    return start.summary;
  } catch {
    return undefined;
  }
}

function readStart(reader: ByteReader) {
  if (reader.remaining < SAVE_FILE.magic.length) return undefined;
  let magic = "";
  for (let index = 0; index < SAVE_FILE.magic.length; index++) magic += String.fromCharCode(reader.u8());
  if (magic !== SAVE_FILE.magic) return undefined;
  const version = reader.u16();
  return { version: version, summary: readSummary(reader) };
}

function writeSummary(out: ByteWriter, summary: SaveSummary) {
  out.string(summary.kind);
  out.f64(summary.savedAt);
  out.u32(summary.seed);
  out.string(summary.director);
  out.u32(summary.day);
  out.u8(summary.hour);
}

function readSummary(reader: ByteReader): SaveSummary {
  return {
    kind: reader.string() as SaveKind,
    savedAt: reader.f64(),
    seed: reader.u32(),
    director: reader.string(),
    day: reader.u32(),
    hour: reader.u8(),
  };
}

function writeEnums(out: ByteWriter) {
  const enums = saveEnums();
  const keys = enumKeys();
  out.u16(keys.length);
  for (const key of keys) {
    const entries = enumEntries(enums[key]);
    out.string(key);
    out.u16(entries.length);
    for (const [name, id] of entries) {
      out.u16(id);
      out.string(name);
    }
  }
}

// a name gone from today's enum maps to nothing: reading that id is the error, not the load
function readEnums(reader: ByteReader): EnumIds {
  const enums = saveEnums();
  const keys = enumKeys();
  const ids = Object.fromEntries(
    keys.map((key) => [key, { map: new Map<number, number>(), identity: true, maxSaved: -1 }]),
  ) as EnumIds;
  const count = reader.u16();
  for (let index = 0; index < count; index++) {
    const key = reader.string();
    const today = keys.find((known) => known === key);
    const entries = reader.u16();
    for (let entry = 0; entry < entries; entry++) {
      const saved = reader.u16();
      const name = reader.string();
      if (today === undefined) continue;
      const table = ids[today];
      if (saved > table.maxSaved) table.maxSaved = saved;
      const id = (enums[today] as Record<string, unknown>)[name];
      if (typeof id === "number") {
        table.map.set(saved, id);
        if (id !== saved) table.identity = false;
      } else {
        table.identity = false;
      }
    }
  }
  return ids;
}

// numeric enums hold the reverse names too
function enumEntries(table: object) {
  return Object.entries(table).filter(([, id]) => typeof id === "number") as [string, number][];
}
