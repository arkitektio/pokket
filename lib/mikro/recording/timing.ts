import type { AxisCoords } from "./coords";
import {
  began,
  isHold,
  isLoop,
  isRead,
  isRoutine,
  isThere,
  lasted,
  up,
  walk,
  type Placed,
} from "./blocks";
import { valueAt } from "./axisValue";
import { givesLight, type Readout } from "./reading";
import { isZero } from "./route";
import { turnsAround } from "./turn";
import { convert } from "./units";

/** What ran in one turn of a loop a read is in, against time: what a timing diagram draws. */
export type Span = {
  block: number;
  /** The parts it is of; empty for a read nobody named the detector of. */
  parts: string[];
  reads: boolean;
  /** It is the read that was asked about. */
  asked: boolean;
  role: string | null;
  /** Of a routine, what it is called: it is only told of. */
  routine: string | null;
  /** The source that shone meanwhile, and its light in nanometres where it was set to a wavelength. */
  light: { part: string; nm: number | null } | null;
  /** In seconds from the start of the turn. */
  start: number;
  end: number;
  /** Why it was assumed to have run then; null where nobody had to. */
  assumed?: string | null;
};

const repeatsBetween = (here: Placed, outer: Placed): boolean => {
  const around = up(here);
  return around.slice(0, around.indexOf(outer)).some(isLoop);
};

/** What a diagram has a bar for: a routine has one, its steps have none. */
const isDrawn = (here: Placed, position: AxisCoords): boolean =>
  isRoutine(here) ? isThere(here, position) : isHold(here) || isRead(here);

type Held = Pick<Span, "parts" | "light">;

/** What gives no light, and shines on what is recorded all the same: with electrons, ions or X-rays. */
const BEAMS: ReadonlySet<string> = new Set(["ELECTRON_SOURCE", "ION_COLUMN", "XRAY_TUBE"]);
/** Off where one of these was nothing. */
const DRIVEN_BY = ["power", "intensity", "voltage", "current"];

/** The parts of a hold, by bar: together, unless it had several sources on. */
export const heldIn = ({ block, extent }: Placed, position: AxisCoords): Held[] => {
  const settings = block.settings ?? [];
  const said = (of: (typeof settings)[number], name: string) => {
    const one = of.settings.find((setting) => setting.name === name);
    return one && valueAt(one.value, position, extent);
  };
  const shining = settings.filter(
    (one) =>
      (givesLight(one) || (BEAMS.has(one.kind) && (said(one, "voltage") || said(one, "current")))) &&
      !DRIVEN_BY.some((name) => isZero(said(one, name))),
  );
  const lightOf = (one: (typeof settings)[number]) => {
    const set = said(one, "wavelength")?.scalar;
    return {
      part: one.part,
      nm: set && "number" in set ? convert(set.number, set.unit, "nanometer") : null,
    };
  };
  const partsOf = (some: typeof settings) => some.map(({ part }) => part);
  if (shining.length < 2) {
    return [{ parts: partsOf(settings), light: shining.length > 0 ? lightOf(shining[0]) : null }];
  }
  const others = settings.filter((one) => !shining.includes(one));
  return [
    ...shining.map((one) => ({ parts: [one.part], light: lightOf(one) })),
    ...(others.length > 0 ? [{ parts: partsOf(others), light: null }] : []),
  ];
};

type Time = Pick<Span, "start" | "end" | "assumed">;

/** Why its time is only assumed: how long it took, or when it or what is around it in the turn began. */
const assumedIn = (here: Placed, turn: Placed, position: AxisCoords): string | null => {
  const around = up(here);
  const inTurn = [here, ...around.slice(0, around.indexOf(turn))];
  const said = [
    here.block.duration && valueAt(here.block.duration, position, here.extent),
    ...inTurn.map((one) => one.block.at && valueAt(one.block.at, position, one.around)),
  ];
  return said.find((answer) => answer?.knownBy === "ASSUMED")?.reason ?? null;
};

export type Cycle = {
  /** The loop it is a turn of; where nothing repeats, the outermost block; or what was around the read alone. */
  turn: Placed;
  /** Of the turn it is only this read, and what was on meanwhile: nobody said when the others were. */
  alone: boolean;
  spans: Span[];
  /** The reads that have a bar. */
  reads: Placed[];
};

/**
 * One turn of the nearest loop around a read anybody said the times of: how long
 * a pixel took, else a picture. As its holds and reads stood in it: only what is
 * said to have begun, and lasted, at some time. A source that was on around all
 * of it, or around some of it, shone for as long as that, unless it is said when
 * in there it did: a pulse, whose power is held around. What was read over and
 * over while something was held was read for as long as that. Null where all that
 * is less than two things, or nobody said how long any took. Where several were
 * read in turn, and nobody said when each was, it is only what was around this one.
 */
export const cycleOf = (readout: Readout, position: AxisCoords): Cycle | null => {
  const [nearest, ...further] = turnsAround(readout.read);
  if (!nearest) return null;
  const has = (cycle: Cycle | null) => cycle !== null && cycle.spans.some(({ asked }) => asked);
  const near = cycleIn(nearest, readout, position);
  if (near && has(near) && near.whole) return near;
  const around = up(readout.read);
  const closer = around.slice(0, around.indexOf(nearest)).reverse();
  for (const turn of closer) {
    const cycle = cycleIn(turn, readout, position);
    if (cycle && has(cycle) && cycle.whole) return { ...cycle, alone: true };
  }
  if (near) return near;
  for (const turn of further) {
    // Further out there is more than this read: its times say nothing without it.
    const cycle = cycleIn(turn, readout, position);
    if (has(cycle)) return cycle;
  }
  return null;
};

const cycleIn = (turn: Placed, { read }: Readout, position: AxisCoords): (Cycle & { whole: boolean }) | null => {
  const drawn = walk(turn).filter((one) => one !== turn && isDrawn(one, position));
  const inTurn = drawn.filter((one) => !repeatsBetween(one, turn));
  const times = new Map<Placed, Time>();
  for (const one of inTurn) {
    // What another channel's read is from is part of the turn as well.
    const start = began(one, position, { since: turn });
    const lasting = lasted(one, position);
    if (start === null || lasting === null) continue;
    times.set(one, { start, end: start + lasting, assumed: assumedIn(one, turn, position) });
  }
  /** When it was read again and again: while the nearest block around it whose time is said was held. */
  const throughout = (one: Placed): Time | undefined => {
    const around = isRead(one) ? up(one) : [];
    const holding = around.slice(0, around.indexOf(turn)).find((outer) => isHold(outer) && times.has(outer));
    return holding && times.get(holding);
  };
  const timeOf = (one: Placed) => (inTurn.includes(one) ? times.get(one) : throughout(one));

  /** From the first to the last of these. */
  const across = (some: readonly Placed[]) => {
    const known = some.flatMap((one) => times.get(one) ?? []);
    return known.length === 0
      ? null
      : {
          start: Math.min(...known.map((one) => one.start)),
          end: Math.max(...known.map((one) => one.end)),
          assumed: known.find((one) => one.assumed)?.assumed ?? null,
        };
  };

  const spansOf = (one: Placed, time: Time): Span[] => {
    const { block } = one;
    const held: Held[] = isRead(one)
      ? [{ parts: block.part != null ? [block.part] : [], light: null }]
      : isRoutine(one)
        ? [{ parts: [...(block.parts ?? [])], light: null }]
        : heldIn(one, position);
    return held.map((some) => ({
      ...some,
      ...time,
      block: block.index,
      reads: isRead(one),
      asked: one === read,
      role: block.role ?? null,
      routine: isRoutine(one) ? (block.name ?? "routine") : null,
    }));
  };
  const sourcesOf = (one: Placed): string[] =>
    isHold(one) ? heldIn(one, position).flatMap(({ light }) => light?.part ?? []) : [];
  const shone = (one: Placed, over: readonly Placed[]): Span[] => {
    const time = across(over);
    const within = new Set(over.flatMap((other) => (other !== one && times.has(other) ? sourcesOf(other) : [])));
    // Only of the source: nobody asked how long the rest was held.
    return (time ? spansOf(one, time) : []).flatMap((span) =>
      span.light && !within.has(span.light.part) ? [{ ...span, parts: [span.light.part] }] : [],
    );
  };

  const spans = [
    // The turn itself, where nothing repeats, is a hold like those around it.
    ...[turn, ...up(turn)].reverse().flatMap((one) => (isHold(one) ? shone(one, inTurn) : [])),
    ...drawn.flatMap((one) => {
      const time = timeOf(one);
      if (time) return spansOf(one, time);
      return isHold(one) && inTurn.includes(one) ? shone(one, walk(one)) : [];
    }),
  ];
  if (spans.length < 2 || !spans.some(({ start, end }) => end > start)) return null;
  const reads = drawn.filter(isRead);
  const timed = reads.filter(timeOf);
  return { turn, alone: false, spans, reads: timed, whole: timed.length === reads.length };
};
