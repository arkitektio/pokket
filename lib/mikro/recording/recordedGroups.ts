import type { AxisCoords } from "./coords";
import {
  answerText,
  recordingAt,
  type Answer,
  type PartReading,
  type PositionReading,
  type RecordedLike,
  type RoutineReading,
  type Statement,
} from "./recordingAt";
import { flameOf, type Flame } from "./flame";
import { cycleOf, type Span } from "./timing";
import { up } from "./blocks";
import { channelsOf, knownAxes, turnName } from "./turn";
import { drawingKey, drawingsAt, type Drawing } from "./drawingAt";
import { readBy } from "./machines";
import { nanometres, soldAs } from "./recordedPath";

/**
 * Which positions of a dataset its recording is asked about, and how the
 * answers are laid out: what several positions share is said once.
 */

/** One place of a layer: a probe's reading (null: the picture) in one channel (null: it has none). */
export type RecordedPosition<R> = {
  reading: R;
  channel: number | null;
  /** What the data there is called, where somebody named it. */
  label?: string | null;
  at: AxisCoords;
};

/** What a channel is called, by its place along its axis. */
export type ChannelNames = ReadonlyMap<number, string>;

/** What is looked at: one position along each `fixed` axis, some channels along the other. */
type Coverage = {
  fixed: Readonly<Record<string, number>>;
  intensityAxis: string | null;
  intensityIndices: ReadonlySet<number>;
};

/** A place per visible channel: a probe reads them all at once. */
export const recordedPositions = <R>(
  coverage: Coverage,
  reading: R,
  names?: ChannelNames,
): RecordedPosition<R>[] => {
  const { intensityAxis, fixed } = coverage;
  if (!intensityAxis) return [{ reading, channel: null, at: { ...fixed } }];
  return [...coverage.intensityIndices]
    .sort((a, b) => a - b)
    .map((channel) => ({
      reading,
      channel,
      label: names?.get(channel),
      at: { ...fixed, [intensityAxis]: channel },
    }));
};

type AnchorLike = {
  channelLabel?: { label?: string | null } | null;
  /** `{"c": 0}`: the position along each axis it pins. */
  coordinates?: unknown;
};

/** When a read was, and by what. */
export type Read = Pick<
  PositionReading,
  "recordedBy" | "start" | "duration" | "repeats" | "combined" | "calculated"
> & {
  /** In seconds after the recording's start. */
  after: number | null;
  /** The axes left open along which it made only some positions. */
  needs: readonly string[];
  /** Nobody said how long it, or anything around it, took. */
  untimed: boolean;
};

export type Timing = {
  /** What one turn of the loop drawn made: null where nothing repeats. */
  turn: string | null;
  /** The channels it made one after another, or that it is only of this one: null where it was one, or all at once. */
  channels: string | null;
  spans: Span[];
  /** Where the time of all of it went, worked out where somebody asks: null where the file does not say. */
  flame: () => Flame | null;
};

export type RecordedGroup<R> = {
  readings: R[];
  /** Whose channels these are; empty when it is the same in every channel shown. */
  channels: { index: number; label: string | null }[];
  /** What it was recorded with, as it was set here: several where that is several machines. */
  drawings: Drawing[];
  timing: Timing | null;
  reads: Read[];
  parts: PartReading[];
  routines: RoutineReading[];
  /** What is not of a part that is listed. */
  stated: Statement[];
  unused: string[];
};

type Section =
  | { kind: "drawing"; drawing: Drawing }
  | { kind: "timing"; timing: Timing }
  | { kind: "read"; read: Read }
  | { kind: "part"; part: PartReading }
  | { kind: "routine"; routine: RoutineReading }
  | { kind: "stated"; stated: Statement }
  | { kind: "unused"; unused: string[] };

/** What one read of one position comes to, on screen. */
type Shown = { answer: PositionReading; drawings: Drawing[]; timing: Timing | null; untimed?: boolean };

/** One turn as it ran, each source with its wavelength: as it was set, else as it is sold. */
const timingAt = (dataset: RecordedLike, { readout, ever }: PositionReading, position: AxisCoords): Timing | null => {
  // The schematic of an MR scanner has the sequence in it.
  if (!readout || readBy(dataset.recordedWith, readout.part) === "mr") return null;
  const sold = soldAs(dataset.recordedWith);
  const nmOf = (part: string) => nanometres(ever.get(part)?.get("wavelength")) ?? sold.get(part) ?? null;
  const cycle = cycleOf(readout, position);
  if (!cycle) return null;
  const axes = knownAxes(dataset);
  const recorded = cycle.spans.filter(({ reads }) => reads);
  const inTurn = recorded.some((one) => recorded.some((other) => other.start >= one.end));
  const several = axes.some(({ type, size }) => type === "CHANNEL" && size > 1);
  const together = inTurn ? channelsOf(cycle.reads, axes) : null;
  return {
    turn: turnName(cycle.turn, readout.read, axes),
    channels: cycle.alone ? (several ? "this channel" : "this read") : together,
    spans: cycle.spans.map((span): Span => {
      const { light } = span;
      return light ? { ...span, light: { ...light, nm: light.nm ?? nmOf(light.part) } } : span;
    }),
    flame: () => flameOf(readout.read, position, axes, nmOf),
  };
};

/** Whether nobody said how long a read, or a turn of anything around it, took. */
const isUntimed = (dataset: RecordedLike, { readout }: PositionReading): boolean =>
  readout !== null &&
  readBy(dataset.recordedWith, readout.part) !== "mr" &&
  ![readout.read, ...up(readout.read)].some(({ block }) => block.duration || block.every);

/** Every reading of a position, with what is drawn of it. */
export const shownAt = (
  dataset: RecordedLike,
  position: AxisCoords,
  answers: readonly PositionReading[],
): Shown[] =>
  answers.map((answer) => ({
    answer,
    drawings: drawingsAt(dataset, answer, position),
    timing: timingAt(dataset, answer, position),
    untimed: isUntimed(dataset, answer),
  }));

const textOf = (answer: Answer | null) => answer && [answerText({ name: "", answer }), answer.knownBy, answer.reason];

const sectionsOf = ({ answer, drawings, timing, untimed = false }: Shown): [string, Section][] => {
  const sections: [string, Section][] = [];
  for (const drawing of drawings) sections.push([`drawing|${drawingKey(drawing)}`, { kind: "drawing", drawing }]);
  if (timing) sections.push([`timing|${JSON.stringify(timing)}`, { kind: "timing", timing }]);
  const { readout, recordedBy, start, duration, repeats, combined, calculated } = answer;
  if (readout) {
    const after = readout.start;
    const { needs } = readout;
    const read: Read = { recordedBy, start, duration, repeats, combined, calculated, after, needs, untimed };
    const several = repeats > 1 || combined.length > 0 || calculated.length > 0;
    if (recordedBy !== null || after !== null || duration || several || untimed) {
      const how = [repeats, combined, calculated, needs, untimed];
      const key = JSON.stringify([recordedBy, after, textOf(duration), how]);
      sections.push([`read|${key}`, { kind: "read", read }]);
    }
  }
  for (const part of answer.parts) {
    const said = [...part.settings, ...part.stated].map((one) => [one.name, ...(textOf(one.answer) ?? [])]);
    const key = JSON.stringify([part.id, part.relation, part.role, part.untilRead, textOf(part.duration), said]);
    sections.push([`part|${key}`, { kind: "part", part }]);
  }
  for (const routine of answer.routines) {
    const found = routine.found.map((one) => [
      one.part,
      one.settings.map((setting) => [setting.name, ...(textOf(setting.answer) ?? [])]),
    ]);
    const key = JSON.stringify([routine.block, routine.earlier, textOf(routine.duration), found]);
    sections.push([`routine|${key}`, { kind: "routine", routine }]);
  }
  const withParts = new Set(answer.parts.flatMap(({ stated }) => stated));
  for (const stated of answer.stated) {
    if (withParts.has(stated)) continue;
    const { kind, name, about, relation } = stated;
    const key = JSON.stringify([kind, name, about, relation, textOf(stated.answer)]);
    sections.push([`stated|${key}`, { kind: "stated", stated }]);
  }
  if (answer.unused.length > 0) {
    sections.push([`unused|${answer.unused.join("|")}`, { kind: "unused", unused: answer.unused }]);
  }
  return sections;
};

const distinct = <T>(values: readonly T[]): T[] => [...new Set(values)];

/**
 * The answers at `positions` as boxes: everything that holds at the same
 * places goes in one, what is the same everywhere first. A position several
 * detectors made is a place for each of them.
 */
export const groupRecorded = <R>(
  positions: readonly RecordedPosition<R>[],
  shown: readonly (readonly Shown[])[],
): RecordedGroup<R>[] => {
  const all = positions.flatMap((position, index) =>
    (shown[index] ?? []).map((one) => ({ position, sections: sectionsOf(one) })),
  );
  const holds = new Map<string, { section: Section; places: number[] }>();
  all.forEach(({ sections }, place) => {
    for (const [key, section] of sections) {
      const seen = holds.get(key);
      if (!seen) holds.set(key, { section, places: [place] });
      else if (!seen.places.includes(place)) seen.places.push(place);
    }
  });

  const boxes = new Map<string, { places: number[]; sections: Section[] }>();
  const put = (places: number[], section: Section) => {
    const key = places.join(",");
    const box = boxes.get(key);
    if (box) box.sections.push(section);
    else boxes.set(key, { places, sections: [section] });
  };
  const readingOf = (place: number) => all[place].position.reading;
  const channelOf = (place: number) => all[place].position.channel;
  for (const { section, places } of holds.values()) {
    const readings = distinct(places.map(readingOf));
    const channels = distinct(places.map(channelOf));
    const covered = distinct(places.map((place) => all[place].position));
    // A caption names readings and channels. Where it is not each of these in
    // each of those, one box per reading says it without ambiguity.
    if (covered.length === readings.length * channels.length) put(places, section);
    else {
      for (const reading of readings) {
        put(places.filter((place) => readingOf(place) === reading), section);
      }
    }
  }

  const everyChannel = distinct(positions.map((position) => position.channel)).length;
  return [...boxes.values()]
    .sort((a, b) => b.places.length - a.places.length || a.places[0] - b.places[0])
    .map(({ places, sections }) => {
      const channels = distinct(places.map(channelOf));
      const named = channels.length === everyChannel && everyChannel > 1 ? [] : channels;
      const group: RecordedGroup<R> = {
        readings: distinct(places.map(readingOf)),
        channels: named.flatMap((index) => {
          if (index === null) return [];
          const place = places.find((one) => channelOf(one) === index);
          const label = place === undefined ? null : all[place].position.label;
          return [{ index, label: label ?? null }];
        }),
        drawings: [],
        timing: null,
        reads: [],
        parts: [],
        routines: [],
        stated: [],
        unused: [],
      };
      for (const section of sections) {
        if (section.kind === "drawing") group.drawings.push(section.drawing);
        else if (section.kind === "timing") group.timing = section.timing;
        else if (section.kind === "read") group.reads.push(section.read);
        else if (section.kind === "part") group.parts.push(section.part);
        else if (section.kind === "routine") group.routines.push(section.routine);
        else if (section.kind === "stated") group.stated.push(section.stated);
        else group.unused.push(...section.unused);
      }
      return group;
    });
};

/** More names than this are a list to scroll through, not boxes to compare. */
const MOST_NAMED = 64;

/** Settings that decide which way the light went. */
const DECIDING: ReadonlySet<string> = new Set(["slot", "in_beam", "open"]);

/** The axes along which another detector recorded, or the light went another way. */
const partingAxes = (dataset: RecordedLike): string[] =>
  recordingAt(dataset, {}).flatMap(({ readout }) =>
    readout
      ? [
          ...readout.needs,
          ...readout.held.flatMap(({ settings }) =>
            [...settings].flatMap(([name, answer]) => (DECIDING.has(name) ? answer.needs : [])),
          ),
        ]
      : [],
  );

/**
 * The positions a whole dataset is described at: one per channel somebody named,
 * or per part of it that was recorded another way. Every other axis is left
 * open, and a setting that follows one says so.
 */
export const wholePositions = (
  dataset: RecordedLike,
  named?: { axis: string; names: ChannelNames } | null,
): RecordedPosition<null>[] => {
  const lengthOf = (axis: string) => dataset.shape[dataset.axisNames.indexOf(axis)] ?? 0;
  const axes = [...(named ? [named.axis] : []), ...partingAxes(dataset)];
  const axis = axes.find((name) => lengthOf(name) > 0 && lengthOf(name) <= MOST_NAMED);
  if (axis === undefined) return [{ reading: null, channel: null, at: {} }];
  return Array.from({ length: lengthOf(axis) }, (_, channel) => ({
    reading: null,
    channel,
    label: axis === named?.axis ? named.names.get(channel) : null,
    at: { [axis]: channel },
  }));
};

/** What anchors call the positions along an axis: the first axis a label is about alone. */
export const channelNames = (
  anchors: readonly AnchorLike[],
): { axis: string; names: ChannelNames } | null => {
  let axis: string | null = null;
  const names = new Map<number, string>();
  for (const { channelLabel, coordinates } of anchors) {
    const pinned = Object.entries((coordinates ?? {}) as Record<string, unknown>);
    if (!channelLabel?.label || pinned.length !== 1) continue;
    const [[name, index]] = pinned;
    if (typeof index !== "number" || (axis !== null && axis !== name)) continue;
    axis = name;
    names.set(index, channelLabel.label);
  }
  return axis === null ? null : { axis, names };
};
