import type { ClaimKind, HoldRole, InstrumentElementKind } from "@/lib/mikro/api/graphql";
import type { AxisCoords } from "./coords";
import { indexIn, valueAt, type Extent, type ValueAnswer } from "./axisValue";
import {
  began,
  covers,
  isHold,
  isLoop,
  isRead,
  isThere,
  lasted,
  up,
  walk,
  type ClaimLike,
  type Placed,
  type SettingsLike,
} from "./blocks";

/**
 * What was so when one position was recorded: mikro's `recordkit/reading.py`,
 * worked out here. It starts at the read that made the position and looks
 * outward, at what was held around it, together with it, before and after.
 * `reading.test.ts` holds it to answers the server gave.
 */

/** How a held setting stands to a read: the server's `HeldRelation`. */
export type Relation = "AROUND" | "TOGETHER" | "PARALLEL" | "BEFORE" | "AFTER" | "UNKNOWN";

const IN_EFFECT: ReadonlySet<Relation> = new Set(["AROUND", "TOGETHER", "UNKNOWN"]);
/** Whether it was so during the read. */
export const isInEffect = ({ relation }: { relation: Relation }): boolean => IN_EFFECT.has(relation);

/** One part's settings, as one block held them. */
export type HeldPart = {
  block: number;
  part: string;
  kind: InstrumentElementKind;
  relation: Relation;
  /** It says that a source was on. */
  givesLight: boolean;
  /** Less those a block inside it held differently for the whole read. */
  settings: Map<string, ValueAnswer>;
  role: HoldRole | null;
  duration: ValueAnswer | null;
  /**
   * In seconds, from when it began to when the read did, the first time; from middle
   * to middle on an MR scanner, and to the read of the middle of the frequencies.
   */
  untilRead: number | null;
};

/** One thing the machine stated, as it was for a read. */
export type StatedPart = {
  /** The hold or the read it stands on. Null: the whole recording. */
  block: number | null;
  part: string | null;
  kind: ClaimKind;
  name: string | null;
  of: string | null;
  relation: Relation;
  answer: ValueAnswer;
};

/** One read that made a position. */
export type Readout = {
  read: Placed;
  part: string | null;
  held: HeldPart[];
  /** What the machine said came of it, the closest to the read first. */
  stated: StatedPart[];
  /** In seconds from the recording's start: its first turn's beginning, its last one's end. */
  start: number | null;
  end: number | null;
  duration: ValueAnswer | null;
  /** Axes left open along which this read made only some positions. */
  needs: string[];
  /** Axes nobody says how it went through. */
  unsaid: string[];
  /** Axes whose values were calculated from this read and others. */
  calculated: string[];
};

const SOURCES: ReadonlySet<string> = new Set(["LASER", "LAMP"]);

/** Whether settings say that a source was on: by what it gave, or by saying nothing else. */
export const givesLight = ({ kind, settings }: SettingsLike): boolean =>
  SOURCES.has(kind) &&
  (settings.length === 0 || settings.some(({ name }) => name === "power" || name === "intensity"));

const durationOf = ({ block, extent }: Placed, position: AxisCoords): ValueAnswer | null =>
  block.duration ? valueAt(block.duration, position, extent) : null;

const partsOf = (
  here: Placed,
  position: AxisCoords,
  relation: Relation,
  untilRead: number | null = null,
): HeldPart[] =>
  (here.block.settings ?? []).map((one) => ({
    block: here.block.index,
    part: one.part,
    kind: one.kind,
    relation,
    givesLight: givesLight(one),
    settings: new Map(
      one.settings.map(({ name, value }) => [name, valueAt(value, position, here.extent)]),
    ),
    role: here.block.role ?? null,
    duration: isHold(here) ? durationOf(here, position) : null,
    untilRead,
  }));

export const statedAt = (
  block: number | null,
  claims: readonly ClaimLike[],
  position: AxisCoords,
  extent: Extent,
  relation: Relation,
): StatedPart[] =>
  claims.map(({ part = null, kind, name = null, of = null, value }) => ({
    block,
    part,
    kind,
    name,
    of,
    relation,
    answer: valueAt(value, position, extent),
  }));

type Found = Pick<Readout, "held" | "stated">;

/** All that one block says. */
const take = (
  found: Found,
  here: Placed,
  position: AxisCoords,
  relation: Relation,
  untilRead: number | null = null,
): void => {
  const { index, stated = [] } = here.block;
  found.held.push(...partsOf(here, position, relation, untilRead));
  found.stated.push(...statedAt(index, stated, position, here.extent, relation));
};

/** When something began, after the start of `since`: of a pulse or an echo, its middle. */
const momentOf = (
  here: Placed,
  position: AxisCoords,
  since: Placed,
): number | null => {
  const start = began(here, position, { since });
  return start === null || !here.centred ? start : start + (lasted(here, position) ?? 0) / 2;
};

/**
 * A position, with the turn that read the middle of the frequencies along the raw axes.
 * Null: it went through frequencies since then, and nobody said which was the middle.
 */
const atMiddle = (read: Placed, outer: Placed, position: AxisCoords): AxisCoords | null => {
  const middle: Record<string, number> = { ...position };
  for (const one of up(read)) {
    if (one === outer) break;
    for (const { axis } of isLoop(one) ? (one.block.over ?? []) : []) {
      const raw = read.raw.get(axis);
      if (!raw || position[axis] !== undefined) continue;
      if (raw.centerIndex != null) middle[axis] = raw.centerIndex;
      else if ((raw.by ?? "FOURIER") === "FOURIER" && raw.size !== 1) return null;
    }
  }
  return middle;
};

/** How long after a hold began the read did. No hold: after `outer` itself, which is around both. */
export const untilRead = (
  hold: Placed | null,
  read: Placed,
  outer: Placed,
  there: AxisCoords,
  position: AxisCoords,
): number | null => {
  const middle = atMiddle(read, outer, position);
  const reading = middle && momentOf(read, middle, outer);
  if (reading === null || !hold) return reading;
  // Times are counted from the excitation; that another pulse comes first says no time.
  if (hold.centred && !hold.block.at && hold.block.role !== "EXCITATION") return null;
  const held = momentOf(hold, there, outer);
  return held === null ? null : reading - held;
};

/** Whether a loop lies between, one without a name included. */
const hiddenBetween = (here: Placed, outer: Placed): boolean => {
  for (const one of up(here)) {
    if (one === outer) return false;
    if (isLoop(one)) return true;
  }
  return false;
};

/** How two stand that run side by side, one of them repeating: by their times. */
const byTime = (
  hold: Placed,
  read: Placed,
  outer: Placed,
  position: AxisCoords,
): Relation => {
  if (hiddenBetween(hold, outer)) return "PARALLEL";
  const spans: [number, number][] = [];
  for (const one of [hold, read]) {
    const start = began(one, position, { since: outer });
    const end = began(one, position, { last: true, since: outer });
    const lasting = lasted(one, position);
    if (start === null || end === null || lasting === null) return "PARALLEL";
    spans.push([start, end + lasting]);
  }
  const [[start, end], [readStart, readEnd]] = spans;
  if (end <= readStart) return "BEFORE";
  return readEnd <= start ? "AFTER" : "TOGETHER";
};

/** What was held in a block next to the one the read is in. */
const takeBeside = (
  found: Found,
  sibling: Placed,
  inner: Placed,
  outer: Placed,
  position: AxisCoords,
  read: Placed,
  looped: boolean,
): void => {
  const how = outer.block.how ?? "UNKNOWN";
  const everything = walk(sibling);
  // It made other data, and what it held was for that.
  if (how !== "TOGETHER" && everything.some(isRead)) return;
  // The innermost first, as around a read.
  for (const here of everything.reverse()) {
    if (!isHold(here)) continue;
    // Another loop over the same axis is at a turn of its own.
    const there = Object.fromEntries(
      Object.entries(position).filter(
        ([axis, index]) =>
          !here.looped.has(axis) ||
          outer.looped.has(axis) ||
          (here.extent[axis] !== undefined && indexIn(here.extent[axis], index) >= 0),
      ),
    );
    if (!isThere(here, there)) continue;
    let relation: Relation;
    if (how === "IN_TURN") {
      relation = outer.inside.indexOf(sibling) < outer.inside.indexOf(inner) ? "BEFORE" : "AFTER";
    } else if (how === "UNKNOWN") relation = "UNKNOWN";
    else if (looped || hiddenBetween(here, outer)) {
      relation = byTime(here, read, outer, position);
    } else relation = "TOGETHER";
    const until = hiddenBetween(here, outer)
      ? null
      : untilRead(here, read, outer, there, position);
    take(found, here, there, relation, until);
  }
};

/** What was held for a read, the closest to it first. */
const heldFor = (read: Placed, position: AxisCoords): Found => {
  const found: Found = { held: [], stated: [] };
  take(found, read, position, "AROUND");
  let inner = read;
  let looped = false;
  for (const outer of up(read)) {
    for (const sibling of outer.inside) {
      if (sibling !== inner) {
        takeBeside(found, sibling, inner, outer, position, read, looped);
      }
    }
    if (isHold(outer)) {
      const until = untilRead(null, read, outer, position, position);
      take(found, outer, position, "AROUND", until);
    }
    inner = outer;
    looped ||= isLoop(outer);
  }
  return found;
};

/**
 * Of a setting held by blocks around the read, the innermost. What only ran
 * beside the read overrules nothing: steps in turn all stay, and so does the
 * level they stepped away from.
 */
const closest = (held: readonly HeldPart[], around: Around): HeldPart[] => {
  const over = new Map<string, Set<number>>();
  return held.flatMap((one) => {
    if (!isInEffect(one)) return [one];
    const own = [...one.settings].filter(([name]) => !over.get(`${one.part}|${name}`)?.has(one.block));
    if (one.relation === "AROUND") {
      for (const [name] of own) {
        const key = `${one.part}|${name}`;
        over.set(key, new Set([...(over.get(key) ?? []), ...(around.get(one.block) ?? [])]));
      }
    }
    if (one.settings.size > 0 && own.length === 0) return [];
    return [{ ...one, settings: new Map(own) }];
  });
};

/** The same for what was stated, where the whole recording is around everything. */
const closestStated = (stated: readonly StatedPart[], around: Around): StatedPart[] => {
  const over = new Map<string, Set<number | null>>();
  return stated.filter(({ block, part, kind, name, of, relation }) => {
    const key = JSON.stringify([part, kind, name, of]);
    if (isInEffect({ relation }) && over.get(key)?.has(block)) return false;
    if (relation === "AROUND" && block !== null) {
      over.set(key, new Set([null, ...(over.get(key) ?? []), ...(around.get(block) ?? [])]));
    }
    return true;
  });
};

/** The blocks around each block. */
type Around = ReadonlyMap<number, readonly number[]>;

/** Every read that made a position, and what was held for it. `stated` is of the whole recording. */
export const readoutsAt = (
  placed: readonly Placed[],
  position: AxisCoords,
  dataset: Extent,
  stated: readonly ClaimLike[] = [],
): Readout[] => {
  const overall = statedAt(null, stated, position, dataset, "AROUND");
  const around: Around = new Map(
    placed.map((one) => [one.block.index, up(one).map((outer) => outer.block.index)]),
  );
  return placed
    .filter((one) => isRead(one) && !one.described && isThere(one, position))
    .map((read) => {
      const { block, calculated } = read;
      const covered = covers(read);
      const last = began(read, position, { last: true });
      const lasting = lasted(read, position);
      const found = heldFor(read, position);
      const told = new Set([
        ...read.looped,
        ...(block.gives ?? []),
        ...(block.into ?? []).map((one) => one.axis),
        ...Object.keys(calculated),
      ]);
      return {
        read,
        part: block.part ?? null,
        held: closest(found.held, around),
        stated: closestStated([...found.stated, ...overall], around),
        start: began(read, position),
        end: last === null || lasting === null ? null : last + lasting,
        duration: durationOf(read, position),
        needs: Object.keys(dataset).filter(
          (axis) => position[axis] === undefined && covered[axis].length !== dataset[axis].length,
        ),
        unsaid: Object.keys(dataset).filter((axis) => dataset[axis].length > 1 && !told.has(axis)),
        calculated: Object.keys(dataset).filter((axis) => calculated[axis]),
      };
    });
};
