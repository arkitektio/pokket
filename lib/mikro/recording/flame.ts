import type { AxisCoords } from "./coords";
import { endless, valueAt, type Extent } from "./axisValue";
import { isHold, isLoop, isRead, isRoutine, keptRunning, lasted, turnLength, walk, type Placed } from "./blocks";
import { heldIn, type Span } from "./timing";
import { turnName, type KnownAxis } from "./turn";
import { convert } from "./units";

/**
 * Where the time of a recording went: a flame graph. What ran in a block stands
 * below it, as wide as it took of it. What was repeated is one bar for all its
 * turns together, so there are as many as there are blocks, however many pixels.
 */
export type Bar = Pick<Span, "parts" | "light" | "reads" | "routine" | "assumed"> & {
  block: number;
  /** What one turn of it made; null for what is no loop. */
  turn: string | null;
  turns: number;
  /** How long it took in all, and one turn of it, in seconds. */
  total: number;
  one: number;
  /** The read that was asked about is it, or in it. */
  asked: boolean;
  /** What ran at the same time, or nobody said when: it has no bar of its own. */
  alongside: number;
  /** Nobody said when it began: it stands after what ran before it. */
  follows: boolean;
  /** Where in what is above it, both from 0 to 1. */
  start: number;
  share: number;
  below: Bar[];
};

export type Flame = {
  bars: Bar[];
  total: number;
  /** For how long of that anything was recorded; null where a read has no time. */
  recorded: number | null;
};

type Measured = {
  here: Placed;
  /** How often it was repeated each time it ran. */
  turns: number;
  /** One turn, in seconds: as it was said, or at least as long as what is in it. */
  one: number;
  /** One turn was longer than what is in it. */
  hasOwn: boolean;
  inside: { it: Measured; start: number; weight: number; follows: boolean }[];
};

/** The position itself where the block ran for it, else the first it did run for. */
const spotIn = (extent: Extent, position: AxisCoords): AxisCoords => ({
  ...position,
  ...Object.fromEntries(
    Object.entries(extent).flatMap(([axis, { first, step, length }]) => {
      const turn = position[axis] === undefined ? -1 : (position[axis] - first) / step;
      return Number.isInteger(turn) && turn >= 0 && turn < length ? [] : [[axis, first]];
    }),
  ),
});

const seconds = (value: Placed["block"]["at"], position: AxisCoords, extent: Extent): number | null => {
  const scalar = value && valueAt(value, position, extent).scalar;
  return scalar && "number" in scalar ? convert(scalar.number, scalar.unit, "second") : null;
};

/** How often a loop ran; null where nobody said: pulses are seldom counted. */
const turnsOf = ({ block, extent }: Placed): number | null => {
  const over = block.over ?? [];
  if (over.some(({ axis }) => extent[axis] && endless(extent[axis]))) return null;
  return over.length === 0 ? (block.times ?? null) : over.reduce((all, { axis }) => all * (extent[axis]?.length ?? 1), 1);
};

/** How long a turn of a loop took: as it was said, else on average, from when the first and the last began. */
const oneTurn = (here: Placed, turns: number, spot: AxisCoords): number | null => {
  const every = turnLength(here, spot);
  const { starts, over = [] } = here.block;
  if (every !== null || !starts || turns < 2) return every;
  const at = (last: boolean) =>
    seconds(
      starts,
      {
        ...spot,
        ...Object.fromEntries(
          over.flatMap(({ axis }) => {
            const run = here.extent[axis];
            return run ? [[axis, run.first + (last ? run.step * (run.length - 1) : 0)]] : [];
          }),
        ),
      },
      here.extent,
    );
  const [first, last] = [at(false), at(true)];
  return first === null || last === null || last <= first ? null : (last - first) / (turns - 1);
};

/** In how many of the turns around it a block ran, from 0 to 1. */
const weightOf = ({ block, around, parent }: Placed): number =>
  (block.where ?? []).reduce((all, { axis }) => {
    const [some, of] = [around[axis]?.length, parent?.extent[axis]?.length];
    return some === undefined || !of ? all : all * (some / of);
  }, 1);

/** Null where nobody said how long it, or anything in it, took, or how often it ran. */
const measure = (here: Placed, position: AxisCoords): Measured | null => {
  const turns = isLoop(here) ? turnsOf(here) : 1;
  if (turns === null) return null;
  const inside: Measured["inside"] = [];
  let ended = 0;
  for (const one of here.inside) {
    const it = measure(one, position);
    if (!it) continue;
    const weight = weightOf(one);
    const at = seconds(one.block.at, spotIn(one.around, position), one.around);
    const start = at ?? (here.block.how === "IN_TURN" ? ended : 0);
    inside.push({ it, start, weight, follows: at === null && start > 0 });
    ended = Math.max(ended, start + it.one * it.turns * weight);
  }
  // Something may have begun before what the times are counted from.
  const from = Math.min(0, ...inside.map(({ start }) => start));
  const filled = ended - from;
  const spot = spotIn(here.extent, position);
  const said = isLoop(here) ? oneTurn(here, turns, spot) : lasted(here, spot);
  const one = Math.max(said ?? 0, filled);
  if (!(one > 0)) return null;
  return {
    here,
    turns,
    one,
    hasOwn: one > filled * 1.001,
    inside: inside.map((each) => ({ ...each, start: each.start - from })),
  };
};

type Lying = Measured["inside"][number] & { alongside: number };

/** One bar for what ran at the same time: that with the read asked about, else the longest. */
const inARow = (inside: Measured["inside"], holdsAsked: (one: Measured) => boolean): Lying[] => {
  const row: Lying[] = [];
  let end = Number.NEGATIVE_INFINITY;
  const lengthOf = ({ it, weight }: Measured["inside"][number]) => it.one * it.turns * weight;
  for (const one of [...inside].sort((a, b) => a.start - b.start)) {
    const last = row.at(-1);
    const stops = one.start + lengthOf(one);
    if (!last || one.start >= end - lengthOf(last) * 1e-6) row.push({ ...one, alongside: 0 });
    else {
      const better = holdsAsked(one.it) || (!holdsAsked(last.it) && lengthOf(one) > lengthOf(last));
      row[row.length - 1] = { ...(better ? one : last), alongside: last.alongside + 1 };
    }
    end = Math.max(end, stops);
  }
  return row;
};

/** How long anything was recorded in one run of it. Null: a read in it has no time. */
const recordedIn = (one: Measured): number | null => {
  const { here, turns, inside } = one;
  if (isRead(here)) return one.one;
  const timed = new Set(inside.map(({ it }) => it.here));
  if (here.inside.some((other) => !timed.has(other) && walk(other).some(isRead))) return null;
  let all = 0;
  let end = Number.NEGATIVE_INFINITY;
  let most = 0;
  for (const { it, start, weight } of [...inside].sort((a, b) => a.start - b.start)) {
    const recorded = recordedIn(it);
    if (recorded === null) return null;
    if (recorded === 0) continue;
    // Of several at once, the one that recorded longest.
    if (start >= end * (1 - 1e-9)) {
      all += most;
      most = 0;
    }
    most = Math.max(most, recorded * weight);
    end = Math.max(end, start + it.one * it.turns * weight);
  }
  return (all + most) * turns;
};

export const flameOf = (
  read: Placed,
  position: AxisCoords,
  axes: readonly KnownAxis[],
  /** Of a source no wavelength was set of, what it is sold as. */
  nmOf: (part: string) => number | null = () => null,
): Flame | null => {
  let top = read;
  while (top.parent) top = top.parent;
  const whole = measure(top, position);
  if (!whole) return null;
  const holdsAsked = ({ here }: Measured) => walk(here).includes(read);

  const barsOf = ({ it, start, weight, follows, alongside }: Lying, above: { runs: number; total: number }, among: number): Bar[] => {
    const { here, turns, one, inside } = it;
    const runs = above.runs * weight;
    const total = one * turns * runs;
    const row = inARow(inside, holdsAsked);
    const isPlain = isLoop(here)
      ? turns < 2 && row.length > 0
      : !isRead(here) && (keptRunning(here) || (row.length > 0 && !it.hasOwn && among < 2));
    const from = (start * above.runs) / above.total;
    const share = total / above.total;
    const below = row.flatMap((each) => barsOf(each, { runs: runs * turns, total }, row.length));
    // It only passes on what is in it: a setting held around everything, a loop of one turn.
    if (isPlain) return below.map((bar) => ({ ...bar, start: from + bar.start * share, share: bar.share * share, alongside: bar.alongside + alongside, follows: bar.follows || follows }));

    const held = isHold(here) ? heldIn(here, spotIn(here.extent, position)) : [];
    const lit = held.filter(({ light }) => light);
    const said = here.block.duration && valueAt(here.block.duration, spotIn(here.extent, position), here.extent);
    const within = walk(here);
    const bar: Bar = {
      block: here.block.index,
      turn: isLoop(here) ? (turnName(here, within.includes(read) ? read : (within.find(isRead) ?? read), axes) ?? "turn") : null,
      turns,
      total,
      one,
      parts: isRead(here)
        ? [here.block.part].filter((part) => part != null)
        : isRoutine(here)
          ? [...(here.block.parts ?? [])]
          : (lit.length > 0 ? lit : held).flatMap(({ parts }) => parts),
      light: lit[0]?.light ? { ...lit[0].light, nm: lit[0].light.nm ?? nmOf(lit[0].light.part) } : null,
      reads: isRead(here),
      routine: isRoutine(here) ? (here.block.name ?? "routine") : null,
      assumed: said?.knownBy === "ASSUMED" ? said.reason : null,
      asked: within.includes(read),
      alongside,
      follows,
      start: from,
      share,
      below,
    };
    const [only] = below;
    // A pixel that was nothing but its read is one bar.
    if (below.length === 1 && only.reads && only.share > 0.995) {
      return [{ ...bar, parts: only.parts, reads: true, assumed: only.assumed, alongside: alongside + only.alongside, below: [] }];
    }
    return [bar];
  };

  const total = whole.one * whole.turns;
  const bars = barsOf({ it: whole, start: 0, weight: 1, follows: false, alongside: 0 }, { runs: 1, total }, 1);
  const count = (some: readonly Bar[]): number => some.reduce((all, { below }) => all + 1 + count(below), 0);
  // One bar as wide as everything says nothing of where the time went.
  return count(bars) < 2 ? null : { bars, total, recorded: recordedIn(whole) };
};
