import type {
  BlockOrder,
  ClaimKind,
  Combination,
  HoldRole,
  ReconstructedBy,
  InstrumentElementKind,
} from "@/lib/mikro/api/graphql";
import type { AxisCoords } from "./coords";
import {
  indexIn,
  narrowed,
  allOf,
  valueAt,
  type AxisValueLike,
  type Extent,
  type SliceLike,
} from "./axisValue";
import { convert } from "./units";

/**
 * A recording's blocks, each where it stands, and when each began: mikro's
 * `recordkit/blocks.py`, worked out here. A loop repeats what is in it, a hold
 * keeps settings meanwhile, a read is a detector making data. A reconstruction is
 * around reads that axes of the dataset were calculated from: what was read has axes
 * of its own, known only in it. A routine worked by itself: once, or while what is
 * in it ran. Its steps only tell how, and nothing in them counts as held or read.
 */

type Value = AxisValueLike | null;

export type SettingsLike = {
  part: string;
  kind: InstrumentElementKind;
  settings: readonly { name: string; value: AxisValueLike }[];
};

/** What the machine says came of the settings: a flip angle, a magnification. */
export type ClaimLike = {
  kind: ClaimKind;
  name?: string | null;
  /** What it is of, where the machine states several. */
  of?: string | null;
  /** Null: of all of what it stands on. */
  part?: string | null;
  value: AxisValueLike;
};

/** An axis of what was read, of which the dataset only has what was calculated from it. */
export type RawAxisLike = {
  name: string;
  /** Null: nobody said how many were read. */
  size?: number | null;
  /** The axes of the dataset that came of it. */
  becomes: readonly string[];
  by?: ReconstructedBy | null;
  /** The turn that read the middle of the frequencies. */
  centerIndex?: number | null;
  reversed?: boolean | null;
  oversampling?: number | null;
  acceleration?: number | null;
  referenceLines?: number | null;
  fraction?: number | null;
};

/** Any member of `RecordedBlock`, told apart by `__typename`. */
export type BlockLike = {
  __typename?: string;
  index: number;
  parent?: number | null;
  where: readonly SliceLike[];
  at?: Value;
  // RecordedLoop, RecordedHold, RecordedGroup
  how?: BlockOrder;
  /** How the reads in it that made the same data became one value. */
  combined?: Combination | null;
  // RecordedLoop
  over?: readonly SliceLike[];
  name?: string | null;
  times?: number | null;
  every?: Value;
  starts?: Value;
  ordered?: boolean;
  /** The part each turn waited for. */
  triggeredBy?: string | null;
  // RecordedReconstruction
  axes?: readonly RawAxisLike[];
  method?: string | null;
  kernel?: string | null;
  corrections?: readonly string[];
  // RecordedHold, RecordedRead
  settings?: readonly SettingsLike[];
  stated?: readonly ClaimLike[];
  duration?: Value;
  role?: HoldRole | null;
  // RecordedRead
  part?: string | null;
  gives?: readonly string[];
  into?: readonly SliceLike[];
  measuredAt?: Value;
  // RecordedRoutine
  parts?: readonly string[];
  description?: string | null;
  found?: readonly SettingsLike[];
  /** Which of the blocks in it are how it worked, by `index`. */
  steps?: readonly number[];
};

export type RecordingLike = {
  startedAt?: string | null;
  endedAt?: string | null;
  blocks: readonly BlockLike[];
  /** What it all came to. */
  stated: readonly ClaimLike[];
};

export type Placed = {
  block: BlockLike;
  parent: Placed | null;
  /** What ran in it. */
  inside: Placed[];
  /** Of a routine, how it worked: told apart from what ran in it. */
  steps: Placed[];
  /** It is only told of: a step of a routine, or in one. */
  described: boolean;
  /** Its `at` says its middle, as of a pulse and an echo. */
  centred: boolean;
  /** What is around it runs over these positions, less those its `where` leaves out. */
  around: Extent;
  /** What its own values and those in it run over: a loop adds its own. */
  extent: Extent;
  /** The axes, and named loops, repeated around it or by it. */
  looped: ReadonlySet<string>;
  /** The axes a reconstruction around it read. One nobody gave a size has no extent. */
  raw: ReadonlyMap<string, RawAxisLike>;
  /** The axes of the dataset it calculated, and which positions. No extent has them. */
  calculated: Extent;
};

export const isLoop = ({ block }: Placed): boolean => block.__typename === "RecordedLoop";
export const isHold = ({ block }: Placed): boolean => block.__typename === "RecordedHold";
export const isRead = ({ block }: Placed): boolean => block.__typename === "RecordedRead";
export const isRoutine = ({ block }: Placed): boolean => block.__typename === "RecordedRoutine";
export const isReconstruction = ({ block }: Placed): boolean =>
  block.__typename === "RecordedReconstruction";
const isKnown = (placed: Placed): boolean =>
  isLoop(placed) ||
  isHold(placed) ||
  isRead(placed) ||
  isRoutine(placed) ||
  isReconstruction(placed) ||
  placed.block.__typename === "RecordedGroup";

/** Whether there is a block in it that this version has no words for. */
export const hasUnknown = (placed: readonly Placed[]): boolean => placed.some((one) => !isKnown(one));

/** Every block, as listed: each after what it is in. `isCentred` tells of which the `at` says the middle. */
export const place = (
  blocks: readonly BlockLike[],
  dataset: Extent,
  isCentred: (here: Placed) => boolean = () => false,
): Placed[] => {
  const byIndex = new Map<number, Placed>();
  return [...blocks]
    .sort((a, b) => a.index - b.index)
    .map((block) => {
      const parent = block.parent == null ? null : (byIndex.get(block.parent) ?? null);
      const around = narrowed(parent?.extent ?? dataset, block.where);
      const looped = parent?.looped ?? new Set<string>();
      const { raw, calculated } = parent ?? { raw: new Map<string, RawAxisLike>(), calculated: {} };
      const isStep = parent?.block.steps?.includes(block.index) ?? false;
      const here: Placed = {
        block,
        parent,
        inside: [],
        steps: [],
        described: isStep || (parent?.described ?? false),
        centred: false,
        around,
        extent: around,
        looped,
        raw,
        calculated,
      };
      if (isLoop(here)) {
        const over = block.over ?? [];
        here.extent = narrowed(around, over);
        if (block.name != null && block.times != null) {
          here.extent = { ...around, [block.name]: allOf(block.times) };
        }
        const axes = block.name != null ? [block.name] : over.map((one) => one.axis);
        here.looped = new Set([...looped, ...axes]);
      } else if (isRead(here)) here.extent = narrowed(around, block.into ?? []);
      else if (isReconstruction(here)) {
        const axes = block.axes ?? [];
        const made = new Set(axes.flatMap((one) => one.becomes));
        const entries = Object.entries(around);
        here.raw = new Map([...raw, ...axes.map((one) => [one.name, one] as const)]);
        here.calculated = {
          ...calculated,
          ...Object.fromEntries(entries.filter(([axis]) => made.has(axis))),
        };
        here.extent = {
          ...Object.fromEntries(entries.filter(([axis]) => !made.has(axis))),
          ...Object.fromEntries(
            axes.flatMap(({ name, size }) => (size == null ? [] : [[name, allOf(size)]])),
          ),
        };
      }
      here.centred = isCentred(here);
      (isStep ? parent?.steps : parent?.inside)?.push(here);
      byIndex.set(block.index, here);
      return here;
    });
};

/** Itself and what ran in it, as listed. The steps of a routine did not: they are how it worked. */
export const walk = (here: Placed): Placed[] => [here, ...here.inside.flatMap(walk)];

/** What is around it, the nearest first. */
export const up = (here: Placed): Placed[] =>
  here.parent ? [here.parent, ...up(here.parent)] : [];

/** Whether it is a routine that kept running while others did: a focus lock, not an autofocus. */
export const keptRunning = (here: Placed): boolean => isRoutine(here) && here.inside.length > 0;

/** The positions it is about, calculated ones included. */
export const covers = ({ extent, calculated }: Placed): Extent => ({ ...extent, ...calculated });

/** Whether a position is one it ran for. */
export const isThere = (here: Placed, position: AxisCoords): boolean => {
  const covered = covers(here);
  return Object.entries(position).every(
    ([axis, index]) => !covered[axis] || indexIn(covered[axis], index) >= 0,
  );
};

// ---- Times, in seconds ----

const secondsOf = (value: AxisValueLike, position: AxisCoords, extent: Extent): number | null => {
  const { scalar } = valueAt(value, position, extent);
  return scalar && "number" in scalar ? convert(scalar.number, scalar.unit, "second") : null;
};

/** How long a hold, a read or a routine took. */
export const lasted = ({ block, extent }: Placed, position: AxisCoords): number | null =>
  block.duration ? secondsOf(block.duration, position, extent) : null;

/** From one turn of a loop to the next: its repetition time. */
export const turnLength = ({ block, extent }: Placed, position: AxisCoords): number | null =>
  block.every ? secondsOf(block.every, position, extent) : null;

/** The axes a value changes along. */
export const follows = (value: AxisValueLike): string[] => [
  ...(value.axis != null ? [value.axis] : []),
  ...(value.axes ?? []),
  ...(value.values ?? []).flatMap(follows),
  ...(value.pieces ?? []).flatMap((piece) => [
    ...piece.where.map((range) => range.axis),
    ...follows(piece.value),
  ]),
];

/** Turns whose lengths differ are looked at one by one. Past this many, nobody is told. */
const MOST_ADDED = 10_000;

/** A position, with the first or the last turn of every raw axis it leaves out. */
const withRawTurns = (
  { raw, extent }: Placed,
  axes: readonly string[],
  position: AxisCoords,
  last: boolean,
): AxisCoords => {
  const turns: Record<string, number> = {};
  for (const axis of axes) {
    if (!raw.has(axis) || position[axis] !== undefined) continue;
    const covered = extent[axis];
    if (covered) turns[axis] = covered.first + (last ? covered.step * (covered.length - 1) : 0);
    else if (!last) turns[axis] = 0;
  }
  return { ...position, ...turns };
};

/** Which turn of a loop a position is. Null: an axis is missing, or nobody said how long one is. */
const counted = ({ extent }: Placed, axes: readonly string[], position: AxisCoords): number | null => {
  let turn = 0;
  for (const axis of axes) {
    const at = position[axis];
    if (at === undefined) return null;
    const covered = extent[axis];
    if (covered) {
      const index = indexIn(covered, at);
      if (index < 0) return null;
      turn = turn * covered.length + index;
    } else if (turn > 0) return null;
    else turn = at;
  }
  return turn;
};

/** How long after a loop's start its turn at a position began. Of anything else: at once. */
const turnOf = (here: Placed, position: AxisCoords, last: boolean): number | null => {
  if (!isLoop(here)) return 0;
  const { block: loop, extent } = here;
  const over = loop.over ?? [];
  const axes = over.length > 0 ? over.map((one) => one.axis) : loop.name != null ? [loop.name] : [];
  let there = position;
  let turn = 0;
  if (over.length === 0) {
    if (loop.times == null && last) return null;
    turn = last && loop.times ? loop.times - 1 : 0;
    if (loop.name != null) {
      turn = position[loop.name] ?? turn;
      there = { ...position, [loop.name]: turn };
    }
  } else {
    there = withRawTurns(here, axes, position, last);
    const at = counted(here, axes, there);
    if (at === null) return null;
    turn = at;
  }
  if (loop.starts) return secondsOf(loop.starts, there, extent);
  if (turn === 0 && loop.ordered !== false) return 0;
  const { every } = loop;
  if (!every) return null;
  if (!follows(every).some((axis) => axes.includes(axis))) {
    const each = secondsOf(every, there, extent);
    return each === null ? null : turn * each;
  }
  if (turn > MOST_ADDED || axes.some((axis) => !extent[axis])) return null;
  let total = 0;
  for (let before = 0; before < turn; before += 1) {
    const at: Record<string, number> = { ...there };
    let rest = before;
    for (const axis of [...axes].reverse()) {
      const { first, step, length } = extent[axis];
      at[axis] = first + step * (rest % length);
      rest = Math.floor(rest / length);
    }
    const each = secondsOf(every, at, extent);
    if (each === null) return null;
    total += each;
  }
  return total;
};

/** Whether it began with what is around it. */
const isFirst = (here: Placed): boolean => {
  const { parent } = here;
  if (!parent) return true;
  if (parent.steps.includes(here)) return parent.steps.length === 1;
  if (parent.inside.length === 1) return true;
  const how = parent.block.how ?? "UNKNOWN";
  return how === "TOGETHER" || (how === "IN_TURN" && parent.inside[0] === here);
};

export type Timing = {
  /** Of a loop the data does not show, or over a raw axis left open, its last turn: else the first. */
  last?: boolean;
  /** Counted from the start of a turn of this block around it: else from the recording's. */
  since?: Placed | null;
};

/** When a block began, in seconds. Null: nobody said, or the position leaves out an axis it needs. */
export const began = (here: Placed, position: AxisCoords, timing: Timing = {}): number | null => {
  const { block, parent } = here;
  const { since = null, last = false } = timing;
  if (!since && isRead(here) && block.measuredAt) {
    return secondsOf(block.measuredAt, position, here.extent);
  }
  let offset: number | null;
  if (block.at) {
    offset = secondsOf(block.at, position, here.around);
    if (offset !== null && here.centred) {
      offset -= (lasted(here, position) ?? 0) / 2;
    }
    // That a routine which ran once is listed first does not say when it began.
  } else offset = isFirst(here) && (!isRoutine(here) || keptRunning(here)) ? 0 : null;
  if (offset === null || !parent || parent === since) return offset;
  const around = began(parent, position, timing);
  const turn = around === null ? null : turnOf(parent, position, last);
  return around === null || turn === null ? null : around + turn + offset;
};
