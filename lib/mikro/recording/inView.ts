import type { AxisCoords } from "./coords";
import {
  indexIn,
  narrowed,
  valueAt,
  type AxisValueLike,
  type Extent,
  type Positions,
  type Scalar,
} from "./axisValue";
import { follows } from "./blocks";
import { convert } from "./units";

/**
 * What a setting came to over everything that is looked at, which a single
 * position is only the smallest case of: a stretch of an axis, some channels,
 * one time point. Worked out from the recording alone.
 */

/** Some positions along an axis: from the first to the last, or just these. */
export type Seen = { from: number; to: number } | { only: readonly number[] };
/** What is looked at, by axis. One that is not in it is looked at in full. */
export type InView = Readonly<Record<string, Seen>>;

/** The turns, counted through `covered`, that are looked at. */
const turnsOf = (covered: Positions, seen: Seen | undefined): { from: number; to: number } | number[] => {
  if (!seen) return { from: 0, to: covered.length - 1 };
  if ("only" in seen) {
    return seen.only.map((position) => indexIn(covered, position)).filter((turn) => turn >= 0);
  }
  return {
    from: Math.max(0, Math.ceil((seen.from - covered.first) / covered.step)),
    to: Math.min(covered.length - 1, Math.floor((seen.to - covered.first) / covered.step)),
  };
};

/** Whether any of this is looked at. */
export const isSeen = (extent: Extent, view: InView): boolean =>
  Object.entries(view).every(([axis, seen]) => {
    if (!extent[axis]) return true;
    const turns = turnsOf(extent[axis], seen);
    return Array.isArray(turns) ? turns.length > 0 : turns.from <= turns.to;
  });

/** The position of each axis that is looked at in one place only. */
export const pinned = (view: InView): AxisCoords =>
  Object.fromEntries(
    Object.entries(view).flatMap(([axis, seen]): [string, number][] => {
      if ("only" in seen) return seen.only.length === 1 ? [[axis, seen.only[0]]] : [];
      return seen.from === seen.to ? [[axis, seen.from]] : [];
    }),
  );

/** Every value in one, itself included. */
const partsOf = (value: AxisValueLike): AxisValueLike[] => [
  value,
  ...[...(value.values ?? []), ...(value.pieces ?? []).map((piece) => piece.value)].flatMap(partsOf),
];

/** Past this many, nobody is told: a value this uneven has no short range either. */
const MOST_ASKED = 20_000;

/**
 * The positions along an axis that decide what a value ranges over. A line has
 * its ends there, pieces where they begin and end; a list can turn anywhere.
 */
const deciding = (value: AxisValueLike, axis: string, extent: Extent, seen: Seen | undefined): number[] | null => {
  const covered = extent[axis];
  if (!covered) return null;
  const turns = turnsOf(covered, seen);
  const at = (turn: number) => covered.first + turn * covered.step;
  if (Array.isArray(turns)) return turns.map(at);
  const { from, to } = turns;
  if (from > to) return [];
  const parts = partsOf(value);
  const slices = parts.flatMap((one) => (one.pieces ?? []).flatMap(({ where }) => where)).filter((one) => one.axis === axis);
  const isUneven =
    slices.some(({ step }) => (step ?? 1) !== 1) ||
    parts.some((one) => one.__typename === "ListValue" && one.axes?.includes(axis));
  if (isUneven) {
    return to - from >= MOST_ASKED ? null : Array.from({ length: to - from + 1 }, (_, turn) => at(from + turn));
  }
  const ends = slices.flatMap((slice) => {
    const { first, step, length } = narrowed(extent, [slice])[axis];
    const last = first + step * (length - 1);
    return length === 0 ? [] : [first - covered.step, first, last, last + covered.step];
  });
  const chosen = ends.map((position) => indexIn(covered, position)).filter((turn) => turn > from && turn < to);
  return [...new Set([from, ...chosen, to])].map(at);
};

export type Ranging =
  /** The least and the most of it, both the same where it did not change. */
  | { kind: "numbers"; least: number; most: number; unit: string | null; gaps: boolean }
  /** Each different one, in the order of the positions. */
  | { kind: "words"; words: string[]; gaps: boolean }
  /** Nothing is known of it there. */
  | { kind: "unknown" };

const wordOf = (scalar: Scalar): string =>
  "text" in scalar ? scalar.text : "flag" in scalar ? (scalar.flag ? "on" : "off") : String(scalar.number);

/** What a value came to over what is looked at. Null: too much to say, or the array has to be read. */
export const rangeOf = (value: AxisValueLike, extent: Extent, view: InView): Ranging | null => {
  if (partsOf(value).some((one) => one.__typename === "LookupValue")) {
    const { low, high, unit } = value;
    return low == null || high == null
      ? null
      : { kind: "numbers", least: low, most: high, unit: unit ?? null, gaps: false };
  }
  let positions: AxisCoords[] = [{}];
  for (const axis of new Set(follows(value))) {
    const along = deciding(value, axis, extent, view[axis]);
    if (along === null || positions.length * along.length > MOST_ASKED) return null;
    positions = positions.flatMap((position) => along.map((one) => ({ ...position, [axis]: one })));
  }
  const said = positions.map((position) => valueAt(value, position, extent).scalar);
  const known = said.filter((one) => one !== null);
  const gaps = known.length < said.length;
  const [first] = known;
  if (!first) return { kind: "unknown" };
  if ("number" in first) {
    const numbers = known.map((one) => ("number" in one ? convert(one.number, one.unit, first.unit) : null));
    if (numbers.every((one) => one !== null)) {
      const [least, most] = numbers.reduce(([low, high], one) => [Math.min(low, one), Math.max(high, one)], [
        Infinity,
        -Infinity,
      ]);
      return { kind: "numbers", least, most, unit: first.unit, gaps };
    }
  }
  return { kind: "words", words: [...new Set(known.map(wordOf))], gaps };
};
