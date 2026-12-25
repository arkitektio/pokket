import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { InstrumentElementKind } from "@/lib/mikro/api/graphql";
import type { PositionReading } from "../recordingAt";
import { recordingAt, type RecordedLike } from "../recordingAt";
import { hold, loop, of, read, recording } from "../testing";
import {
  channelNames,
  groupRecorded,
  recordedPositions,
  shownAt,
  wholePositions,
  type RecordedPosition,
} from "../recordedGroups";
import { CONFOCAL, MPRAGE, STED } from "../recorded.fixtures";
/* eslint-enable import/first */

const coverage = {
  fixed: { z: 2, y: 5, x: 6 },
  intensityAxis: "c",
  intensityIndices: new Set([1, 0]),
};
const NAMES = new Map([
  [0, "DAPI"],
  [1, "GFP"],
]);

const reading = (parts: Record<string, number>): PositionReading => ({
  readout: null,
  recordedBy: null,
  start: null,
  duration: null,
  repeats: 1,
  combined: [],
  calculated: [],
  parts: Object.entries(parts).map(([id, number]) => ({
    id,
    kind: InstrumentElementKind.Laser,
    name: id,
    relation: "AROUND",
    role: null,
    untilRead: null,
    duration: null,
    settings: [
      {
        name: "power",
        answer: { scalar: { number, unit: "milliwatt" }, needs: [], lookup: null, knownBy: null },
      },
    ],
    stated: [],
  })),
  routines: [],
  stated: [],
  unused: [],
  said: new Map(),
  ever: new Map(),
  standings: new Map(),
  lightWasFor: new Map(),
  pending: [],
});

const group = (positions: RecordedPosition<string>[], answers: PositionReading[][]) =>
  groupRecorded(
    positions,
    answers.map((some) => some.map((answer) => ({ answer, drawings: [], timing: null }))),
  ).map((one) => ({
    readings: one.readings,
    channels: one.channels.map((channel) => channel.label ?? channel.index),
    parts: one.parts.map((part) => part.id),
  }));

describe("recordedPositions", () => {
  it("is a place per visible channel, or one where there are none", () => {
    expect(recordedPositions(coverage, "live").map((one) => one.at)).toEqual([
      { c: 0, z: 2, y: 5, x: 6 },
      { c: 1, z: 2, y: 5, x: 6 },
    ]);
    expect(recordedPositions({ ...coverage, intensityAxis: null }, "live")).toEqual([
      { reading: "live", channel: null, at: { z: 2, y: 5, x: 6 } },
    ]);
  });
});

describe("groupRecorded", () => {
  it("says what every channel shares once, then what is one channel's own", () => {
    const groups = group(recordedPositions(coverage, "live", NAMES), [
      [reading({ stage: 1, violet: 5 })],
      [reading({ stage: 1, cyan: 7 })],
    ]);
    expect(groups).toEqual([
      { readings: ["live"], channels: [], parts: ["stage"] },
      { readings: ["live"], channels: ["DAPI"], parts: ["violet"] },
      { readings: ["live"], channels: ["GFP"], parts: ["cyan"] },
    ]);
  });

  it("keeps two points apart only where they differ", () => {
    const positions = ["1", "2"].map((one) => ({ reading: one, channel: 0, label: "DAPI", at: {} }));
    expect(group(positions, [[reading({ violet: 5, cyan: 1 })], [reading({ violet: 6, cyan: 1 })]])).toEqual([
      { readings: ["1", "2"], channels: ["DAPI"], parts: ["cyan"] },
      { readings: ["1"], channels: ["DAPI"], parts: ["violet"] },
      { readings: ["2"], channels: ["DAPI"], parts: ["violet"] },
    ]);
  });

  it("never captions a pairing that does not hold", () => {
    // The same in channel 0 of one point and channel 1 of the other.
    const positions = ["1", "2"].flatMap((one) =>
      [0, 1].map((channel) => ({ reading: one, channel, at: {} })),
    );
    const groups = group(positions, [
      [reading({ violet: 5 })],
      [reading({})],
      [reading({})],
      [reading({ violet: 5 })],
    ]);
    expect(groups).toEqual([
      { readings: ["1"], channels: [0], parts: ["violet"] },
      { readings: ["2"], channels: [1], parts: ["violet"] },
    ]);
  });

  it("keeps two detectors that made the same data apart, and says once what they share", () => {
    const positions = [{ reading: "live", channel: null, at: {} }];
    expect(group(positions, [[reading({ laser: 5, left: 1 }), reading({ laser: 5, right: 1 })]])).toEqual([
      { readings: ["live"], channels: [], parts: ["laser"] },
      { readings: ["live"], channels: [], parts: ["left"] },
      { readings: ["live"], channels: [], parts: ["right"] },
    ]);
  });

  it("tells of a routine once, where every channel shares it", () => {
    const focus = {
      block: 1,
      name: "Autofocus",
      parts: ["Stage"],
      description: null,
      duration: null,
      found: [],
      kept: false,
      earlier: null,
      needs: [],
    };
    const positions = [0, 1].map((channel) => ({ reading: "a", channel, at: { c: channel } }));
    const answers = positions.map(() => [{ ...reading({ blue: 1 }), routines: [focus] }]);
    const boxes = groupRecorded(
      positions,
      answers.map((some) => some.map((answer) => ({ answer, drawings: [], timing: null }))),
    );
    expect(boxes.map((box) => box.routines.map(({ name }) => name))).toEqual([["Autofocus"]]);
  });

  it("draws the timing of a pulsed pixel", () => {
    const at = { y: 1, x: 1 };
    const intrinsicSystem = { axes: STED.axisNames.map((name) => ({ name, type: "SPACE" as const })) };
    const [{ timing }] = shownAt({ ...STED, intrinsicSystem }, at, recordingAt(STED, at));
    expect(timing?.turn).toBe("pixel");
    expect(timing?.spans.map(({ parts, start, end }) => [parts[0], Math.round(start * 1e12), Math.round(end * 1e12)])).toEqual([
      ["l640", 0, 100],
      ["l775", 100, 700],
      ["apd", 750, 8750],
    ]);
  });

  it("draws the timing of a plain picture too, its laser on for all of it", () => {
    const taken = [read("camera", { duration: "10 millisecond" })];
    const picture = (settings: Record<string, string>, reads = taken): RecordedLike => ({
      axisNames: ["t", "y", "x"],
      shape: [3, 8, 8],
      recordedWith: {
        elements: [{ id: "l", kind: "LASER", nominal: { wavelength: "488 nm" } }, { id: "camera", kind: "CAMERA" }],
      },
      recording: recording(
        hold([of("STAGE", "stage", { z: "4 micrometer" }), of("LASER", "l", settings)], {}, [loop(["t"], reads)]),
      ),
    });
    const timed = (dataset: RecordedLike) =>
      shownAt(dataset, { t: 1 }, recordingAt(dataset, { t: 1 }))[0].timing?.spans.map(({ parts, light, start, end }) => [
        parts, light?.nm && Math.round(light.nm), start, end,
      ]);
    expect(timed(picture({ power: "1 milliwatt" }))).toEqual([
      [["l"], 488, 0, 0.01],
      [["camera"], undefined, 0, 0.01],
    ]);
    // As it was set, before what it is sold as.
    expect(timed(picture({ power: "1 milliwatt", wavelength: "920 nanometer" }))?.[0][1]).toBe(920);
    expect(timed(picture({ power: "0 milliwatt" }))).toBeUndefined();
    expect(timed(picture({ power: "1 milliwatt" }, [read("camera")]))).toBeUndefined();
    const untimed = (dataset: RecordedLike) => {
      const at = [{ reading: "live", channel: null, at: { t: 1 } }];
      return groupRecorded(at, [shownAt(dataset, at[0].at, recordingAt(dataset, at[0].at))])[0].reads[0].untimed;
    };
    expect(untimed(picture({ power: "1 milliwatt" }))).toBe(false);
    expect(untimed(picture({ power: "1 milliwatt" }, [read("camera")]))).toBe(true);
  });

  it("says of which channels a timing is only where they were made one after another", () => {
    const shot = (c: number) => read("camera", { into: { c }, duration: "10 millisecond", at: `${c * 20} millisecond` });
    const picture = (how: "IN_TURN" | "TOGETHER", at?: string): RecordedLike => ({
      axisNames: ["c", "y", "x"],
      shape: [2, 8, 8],
      intrinsicSystem: { axes: [{ name: "c", type: "CHANNEL" }, { name: "y", type: "SPACE" }, { name: "x", type: "SPACE" }] },
      recording: recording(
        hold([of("LASER", "l", { power: "1 milliwatt" })], { how }, [
          shot(0),
          at === undefined ? shot(1) : read("other", { into: { c: 1 }, duration: "10 millisecond", at }),
        ]),
      ),
    });
    const timing = (dataset: RecordedLike) => shownAt(dataset, { c: 0 }, recordingAt(dataset, { c: 0 }))[0].timing;
    expect(timing(picture("IN_TURN"))).toMatchObject({ turn: null, channels: "all 2 channels" });
    expect(timing(picture("TOGETHER", "0 second"))).toMatchObject({ turn: null, channels: null });
  });
});

describe("wholePositions", () => {
  it("is a place per part that was recorded another way, or the dataset as one", () => {
    expect(wholePositions(CONFOCAL).map((one) => one.at)).toEqual([{ c: 0 }, { c: 1 }]);
    expect(wholePositions(MPRAGE).map((one) => one.at)).toEqual([{}]);
  });

  it("is a place per channel somebody named, by its name", () => {
    const camera = {
      axisNames: ["c", "y", "x"],
      shape: [2, 8, 8],
      recording: recording(loop(["c"], [hold([of("LASER", "l", { power: "1 milliwatt" })], {}, [read("camera")])])),
    };
    expect(wholePositions(camera).map((one) => one.at)).toEqual([{}]);
    const anchors = [
      { coordinates: { c: 0 }, channelLabel: { label: "DAPI" } },
      { coordinates: { c: 1, t: 2 }, channelLabel: { label: "never" } },
    ];
    expect(wholePositions(camera, channelNames(anchors))).toEqual([
      { reading: null, channel: 0, label: "DAPI", at: { c: 0 } },
      { reading: null, channel: 1, label: undefined, at: { c: 1 } },
    ]);
  });

  it("takes no axis with more names than anyone would compare", () => {
    const long = { ...CONFOCAL, shape: [500, 10, 512, 512] };
    expect(wholePositions(long).map((one) => one.at)).toEqual([{}]);
  });
});
