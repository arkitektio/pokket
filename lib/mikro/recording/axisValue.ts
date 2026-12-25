import type { KnownBy } from "@/lib/mikro/api/graphql";
import type { AxisCoords } from "./coords";
import { convert, readQuantity } from "./units";

/**
 * What a setting was at one position, worked out here.
 *
 * A recording says each setting once, as a value over the dataset's axes
 * (mikro's `recordkit/values.py`). This is the same reading of it, so a probe
 * fetches the recording once and asks the server nothing per point — the way an
 * attribute plan is fetched once and run on hover. `axisValue.test.ts` holds it
 * to answers the server gave.
 */

/** Some positions of an axis: a lens' slice. */
export type SliceLike = {
  axis: string;
  start?: number | null;
  stop?: number | null;
  step?: number | null;
};

/** Any member of the `AxisValue` union, to any depth. Told apart by `__typename`. */
export type AxisValueLike = {
  __typename?:
    | "ConstantValue"
    | "LinearValue"
    | "ListValue"
    | "PiecesValue"
    | "LookupValue"
    | "SumValue";
  knownBy?: KnownBy | null;
  /** Why it is known like that: of what was worked out or assumed. */
  reason?: string | null;
  // ConstantValue
  quantity?: string | null;
  number?: number | null;
  text?: string | null;
  flag?: boolean | null;
  // LinearValue
  axis?: string;
  start?: string;
  stop?: string | null;
  step?: string | null;
  // ListValue
  axes?: readonly string[];
  numbers?: readonly (number | null)[] | null;
  unit?: string | null;
  texts?: readonly (string | null)[] | null;
  flags?: readonly (boolean | null)[] | null;
  // LookupValue
  dataset?: string;
  low?: number;
  high?: number;
  // SumValue
  values?: readonly AxisValueLike[];
  // PiecesValue
  pieces?: readonly { where: readonly SliceLike[]; value: AxisValueLike }[];
};

/** Positions along an axis: the first, how far apart they are, and how many. */
export type Positions = { first: number; step: number; length: number };

/** What a value covers along each axis: it counts through these, a position is always the dataset's. */
export type Extent = Readonly<Record<string, Positions>>;

export const allOf = (length: number): Positions => ({ first: 0, step: 1, length });

/** Which of these a position is; -1 where it is none of them. */
export const indexIn = ({ first, step, length }: Positions, position: number): number => {
  const index = (position - first) / step;
  return Number.isInteger(index) && index >= 0 && index < length ? index : -1;
};

const lastOf = ({ first, step, length }: Positions): number => first + step * (length - 1);

/** How long an axis is that nobody knows the end of: a table's, whose rows say where they are. As the server has it. */
export const ENDLESS = 2 ** 53;

/** Whether nobody knows where these end. */
export const endless = (positions: Positions): boolean => lastOf(positions) + positions.step >= ENDLESS;

const same = (one: Positions, other: Positions): boolean =>
  one.length === other.length &&
  (one.length === 0 || (one.first === other.first && lastOf(one) === lastOf(other)));

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Those of an axis' positions a slice keeps. */
export const keptOf = (covered: Positions, { start, stop, step }: SliceLike): Positions => {
  const by = step ?? 1;
  const from = start ?? covered.first;
  const until = Math.min(stop ?? Infinity, lastOf(covered) + 1);
  const apart = (covered.step * by) / gcd(covered.step, by);
  let first = Math.max(from, covered.first);
  const tried = first + apart;
  while (first < tried && !(indexIn(covered, first) >= 0 && (first - from) % by === 0)) first += 1;
  if (first >= tried || first >= until) return { first: from, step: 1, length: 0 };
  return { first, step: apart, length: Math.ceil((until - first) / apart) };
};

/** An extent, less what these slices leave out. */
export const narrowed = (extent: Extent, kept: readonly SliceLike[]): Extent => {
  const now: Record<string, Positions> = { ...extent };
  for (const slice of kept) if (extent[slice.axis]) now[slice.axis] = keptOf(extent[slice.axis], slice);
  return now;
};

export type Scalar =
  | { number: number; unit: string | null }
  | { text: string }
  | { flag: boolean };

export type ValueAnswer = {
  /** Null: not known there. */
  scalar: Scalar | null;
  /** The axes the position leaves out and the value depends on. */
  needs: readonly string[];
  /** Where to read it: an array dataset, and the position along its axes. */
  lookup: { dataset: string; at: AxisCoords; unit: string | null } | null;
  knownBy: KnownBy | null;
  reason?: string | null;
};

/** What is made of several values is no surer than the least sure of them. */
const leastSure = (answers: readonly ValueAnswer[]): Pick<ValueAnswer, "knownBy" | "reason"> => {
  const guesses: (KnownBy | null)[] = ["ASSUMED" as KnownBy, "INFERRED" as KnownBy];
  const knownBy = guesses.find((guess) => answers.some((one) => one.knownBy === guess)) ?? answers[0].knownBy;
  const isGuess = guesses.includes(knownBy);
  if (!isGuess && answers.some((one) => one.knownBy !== knownBy)) return { knownBy: null, reason: null };
  const reasons = answers.flatMap((one) => (one.knownBy === knownBy && one.reason ? [one.reason] : []));
  return { knownBy, reason: [...new Set(reasons)].join("; ") || null };
};

const answered = (scalar: Scalar | null): ValueAnswer => ({
  scalar,
  needs: [],
  lookup: null,
  knownBy: null,
});
const needing = (needs: readonly string[]): ValueAnswer => ({
  ...answered(null),
  needs: [...new Set(needs)],
});

/** A whole dataset's extent, off its axes and its shape. */
export const extentOf = (dataset: {
  axisNames: readonly string[];
  shape: readonly number[];
}): Extent =>
  Object.fromEntries(dataset.axisNames.map((axis, i) => [axis, allOf(dataset.shape[i] ?? 0)]));

const constant = (value: AxisValueLike): Scalar | null => {
  if (value.quantity != null) return readQuantity(value.quantity);
  if (value.number != null) return { number: value.number, unit: null };
  if (value.text != null) return { text: value.text };
  return value.flag != null ? { flag: value.flag } : null;
};

const linear = (value: AxisValueLike, position: AxisCoords, extent: Extent): ValueAnswer => {
  const axis = value.axis ?? "";
  const at = position[axis];
  if (at === undefined) return needing([axis]);
  const covered = extent[axis];
  const first = readQuantity(value.start ?? "");
  const end = readQuantity(value.step ?? value.stop ?? "");
  if (!covered || !first || !end) return answered(null);
  const [index, size] = [indexIn(covered, at), covered.length];
  if (index < 0) return answered(null);
  const other = convert(end.number, end.unit, first.unit, value.step != null);
  if (other === null) return answered(null);
  let number: number;
  if (value.step != null) number = first.number + index * other;
  else if (index === size - 1 && size > 1) number = other;
  else number = first.number + ((other - first.number) * index) / Math.max(size - 1, 1);
  return answered({ number, unit: first.unit });
};

const listed = (value: AxisValueLike, position: AxisCoords, extent: Extent): ValueAnswer => {
  const axes = value.axes ?? [];
  const missing = axes.filter((axis) => position[axis] === undefined);
  if (missing.length > 0) return needing(missing);
  let index = 0;
  // The last axis runs fastest.
  for (const axis of axes) {
    const covered = extent[axis];
    const along = covered ? indexIn(covered, position[axis]) : -1;
    if (along < 0) return answered(null);
    index = index * covered.length + along;
  }
  const number = value.numbers?.[index];
  if (number != null) return answered({ number, unit: value.unit ?? null });
  const text = value.texts?.[index];
  if (text != null) return answered({ text });
  const flag = value.flags?.[index];
  return answered(flag != null ? { flag } : null);
};

const lookedUp = (value: AxisValueLike, position: AxisCoords, extent: Extent): ValueAnswer => {
  const axes = value.axes ?? [];
  const missing = axes.filter((axis) => position[axis] === undefined);
  if (missing.length > 0) return needing(missing);
  const at = Object.fromEntries(
    axes.map((axis) => [axis, extent[axis] ? indexIn(extent[axis], position[axis]) : -1]),
  );
  if (Object.values(at).some((index) => index < 0)) return answered(null);
  return {
    ...answered(null),
    lookup: { dataset: value.dataset ?? "", at, unit: value.unit ?? null },
  };
};

const inPieces = (value: AxisValueLike, position: AxisCoords, extent: Extent): ValueAnswer => {
  const needs: string[] = [];
  for (const piece of value.pieces ?? []) {
    const box = narrowed(extent, piece.where);
    const named = piece.where.map((range) => range.axis);
    const elsewhere = named.some(
      (axis) => !box[axis] || (position[axis] !== undefined && indexIn(box[axis], position[axis]) < 0),
    );
    if (elsewhere) continue;
    // A piece over all of an axis holds wherever along it the position is.
    const open = named.filter(
      (axis) => position[axis] === undefined && !same(box[axis], extent[axis]),
    );
    if (open.length === 0) return valueAt(piece.value, position, box);
    needs.push(...open);
  }
  return needing(needs);
};

/** The unit a value is said in: that of its first piece, or of its first part. */
export const unitOf = (value: AxisValueLike): string | null => {
  if (value.pieces?.length) return unitOf(value.pieces[0].value);
  if (value.values?.length) return unitOf(value.values[0]);
  const said = value.quantity ?? value.start;
  return said != null ? (readQuantity(said)?.unit ?? null) : (value.unit ?? null);
};

const summed = (value: AxisValueLike, position: AxisCoords, extent: Extent): ValueAnswer => {
  const parts = value.values ?? [];
  const answers = parts.map((part) => valueAt(part, position, extent));
  const needs = answers.flatMap((answer) => answer.needs);
  if (needs.length > 0) return needing(needs);
  const unit = unitOf(value);
  let number = 0;
  for (const { scalar } of answers) {
    if (!scalar || !("number" in scalar)) return answered(null);
    const added = convert(scalar.number, scalar.unit, unit, true);
    if (added === null) return answered(null);
    number += added;
  }
  return { ...answered({ number, unit }), ...leastSure(answers) };
};

const answerOf = (value: AxisValueLike, position: AxisCoords, extent: Extent): ValueAnswer => {
  switch (value.__typename) {
    case "ConstantValue":
      return answered(constant(value));
    case "LinearValue":
      return linear(value, position, extent);
    case "ListValue":
      return listed(value, position, extent);
    case "LookupValue":
      return lookedUp(value, position, extent);
    case "PiecesValue":
      return inPieces(value, position, extent);
    case "SumValue":
      return summed(value, position, extent);
    default:
      // A kind this version does not know: not known, rather than a guess.
      return answered(null);
  }
};

/** What a value is at a position, and how that is known. */
export const valueAt = (
  value: AxisValueLike,
  position: AxisCoords,
  extent: Extent,
): ValueAnswer => {
  const answer = answerOf(value, position, extent);
  if ((!answer.scalar && !answer.lookup) || answer.knownBy) return answer;
  return { ...answer, knownBy: value.knownBy ?? null, reason: value.reason ?? null };
};
