import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { KnownBy } from "@/lib/mikro/api/graphql";
import { CT_SLICES, DWI, MPRAGE, SIM, STED } from "../recorded.fixtures";
import {
  answerText,
  calculatedRows,
  combinedText,
  lookupKey,
  ranText,
  recordingAt,
  saysMore,
  secondsText,
  untilReadText,
  type RecordedLike,
} from "../recordingAt";
import { block, hold, loop, of, ramp, read, recording, routine } from "../testing";
import { cycleOf } from "../timing";
/* eslint-enable import/first */

/** Two lasers taking turns, a filter wheel and a camera per channel. */
const DATASET: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [2, 3, 64, 64],
  recordedWith: {
    elements: [
      { id: "violet", kind: "LASER", label: "405 nm" },
      { id: "cyan", kind: "LASER", label: "488 nm" },
      {
        id: "wheel",
        kind: "CHANGER",
        label: "Filter wheel",
        slots: [
          { name: "1", holds: "blue-filter" },
          { name: "2", holds: "green-filter" },
        ],
      },
      { id: "blue-filter", kind: "FILTER", label: "450/50" },
      { id: "green-filter", kind: "FILTER", label: "525/50" },
      { id: "left", kind: "CAMERA" },
      { id: "right", kind: "CAMERA" },
    ],
  },
  recording: recording(
    hold(
      [
        of("FILTER", "blue-filter", { transmission: 0.9 }),
        of("FILTER", "green-filter", { transmission: 0.8 }),
      ],
      {},
      [
        loop(
          ["z"],
          [
            hold(
              [
                of("CHANGER", "wheel", { slot: "1" }),
                of("LASER", "violet", {
                  power: { ...ramp("z", "5 milliwatt", { stop: "40 milliwatt" }), knownBy: KnownBy.Set },
                }),
              ],
              {},
              [read("left", { into: { c: 0 }, duration: "10 millisecond" })],
            ),
            hold(
              [
                of("CHANGER", "wheel", { slot: "2" }),
                of("LASER", "cyan", {
                  power: { __typename: "LookupValue", dataset: "7", axes: ["y", "x"], unit: "milliwatt", low: 1, high: 9 },
                }),
              ],
              { at: "100 millisecond" },
              [read("right", { into: { c: 1 }, duration: "20 millisecond" })],
            ),
          ],
          { how: "IN_TURN", every: "250 millisecond" },
        ),
      ],
    ),
    { startedAt: "2026-12-01T10:00:00+00:00", stated: [["FIELD_WIDTH", null, "200 micrometer"]] },
  ),
};

const lines = (position: Record<string, number>, held?: Parameters<typeof recordingAt>[2]) =>
  recordingAt(DATASET, position, held).flatMap((one) =>
    one.parts.map(
      (part) => `${part.name}: ${part.settings.map((said) => `${said.name} ${answerText(said)}`).join(", ")}`,
    ),
  );

describe("recordingAt", () => {
  it("puts one place back together, leaving out what the light did not meet", () => {
    const at = { c: 0, z: 2, y: 5, x: 6 };
    const [reading, ...others] = recordingAt(DATASET, at);
    expect(others).toEqual([]);
    expect(reading.recordedBy).toBe("left");
    expect(reading.start?.toISOString()).toBe("2026-12-01T10:00:00.500Z");
    expect(lines(at)).toEqual(["405 nm: power 40 mW", "Filter wheel: slot 1", "450/50: transmission 90 %"]);
    expect(reading.unused.sort()).toEqual(["488 nm", "right"]);
    expect(reading.stated.map(answerText)).toEqual(["200 µm"]);
    expect(reading.pending).toEqual([]);
  });

  it("counts a channel's turn into when it was", () => {
    const [reading] = recordingAt(DATASET, { c: 1, z: 1, y: 0, x: 0 });
    expect(reading.start?.toISOString()).toBe("2026-12-01T10:00:00.350Z");
  });

  it("reads a number held in an array once it is there, and says when it cannot", () => {
    const at = { c: 1, z: 0, y: 5, x: 6 };
    const [lookup] = recordingAt(DATASET, at)[0].pending;
    expect(lookup).toEqual({ dataset: "7", at: { y: 5, x: 6 }, unit: "milliwatt" });
    const power = (held?: number | null | "failed") =>
      lines(at, held === undefined ? undefined : new Map([[lookupKey(lookup), held]]))[0];
    expect(power()).toBe("488 nm: power …");
    expect(power(3.25)).toBe("488 nm: power 3.25 mW");
    expect(power(null)).toBe("488 nm: power not known");
    expect(power("failed")).toBe("488 nm: power could not be read");
  });

  it("names the axis a place leaves open", () => {
    const [reading] = recordingAt(DATASET, { c: 0 });
    expect(reading.start).toBeNull();
    expect(lines({ c: 0 })[0]).toBe("405 nm: power varies along z");
  });

  it("is a reading for each detector that made the data", () => {
    const both = recording(block("TOGETHER", [read("left", { gives: ["c", "z", "y", "x"] }), read("right", { gives: ["c", "z", "y", "x"] })]));
    const readings = recordingAt({ ...DATASET, recording: both }, { c: 0 });
    expect(readings.map((one) => one.recordedBy)).toEqual(["left", "right"]);
  });

  it("says what became of the reads of one place, and counts those nobody said that of", () => {
    const pixel = [read("left", { gives: ["c", "z", "y", "x"] })];
    const at = (combined: "MEAN" | undefined) => {
      const line = loop([], [loop([], pixel, { times: 2, combined: "SUM" })], { times: 8, combined });
      return recordingAt({ ...DATASET, recording: recording(line) }, { c: 0 })[0];
    };
    expect([at("MEAN").repeats, combinedText(at("MEAN").combined)]).toEqual([1, "2 added up, 8 averaged"]);
    expect([at(undefined).repeats, combinedText(at(undefined).combined)]).toEqual([8, "2 added up"]);
  });

  it("says that two detectors were added up, of each of them", () => {
    const gives = ["c", "z", "y", "x"];
    const both = block("TOGETHER", [read("left", { gives }), read("right", { gives })], undefined, "SUM");
    const readings = recordingAt({ ...DATASET, recording: recording(both) }, { c: 0 });
    expect(readings.map((one) => combinedText(one.combined))).toEqual(["2 added up", "2 added up"]);
  });

  it("is one bare reading where nobody said what was read", () => {
    const [bare, ...others] = recordingAt({ ...DATASET, recording: null }, { c: 0 });
    expect([bare.readout, others]).toEqual([null, []]);
  });
});

describe("what was calculated", () => {
  const rows = (dataset: RecordedLike, at = {}) =>
    recordingAt(dataset, at).flatMap(({ calculated }) => calculated.flatMap(calculatedRows));

  it("says what was read for each axis, and how", () => {
    expect(rows(MPRAGE)).toEqual([
      ["y", "128 ky, 2× accelerated"],
      ["z", "176 kz, middle at 88"],
      ["x", "512 kx, 2× oversampled"],
      ["from", "frequencies"],
      ["method", "GRAPPA"],
    ]);
    expect(rows(SIM, { z: 2 })).toContainEqual(["x, y", "3 angle × 3 phase"]);
    expect(rows(CT_SLICES, { z: 2 })).toContainEqual(["corrected", "beam hardening"]);
  });

  it("is no repeat, and no position left open", () => {
    const [sim] = recordingAt(SIM, { z: 2 });
    expect([sim.repeats, sim.readout?.needs, sim.readout?.calculated]).toEqual([1, [], ["y", "x"]]);
    expect(secondsText(sim.readout!.start!)).toBe("2 s");
  });

  it("counts from each pulse to the middle of the frequencies", () => {
    const until = recordingAt(MPRAGE, {})[0].parts.map((part) => [part.role, part.untilRead && untilReadText(part.untilRead)]);
    expect(until).toEqual(expect.arrayContaining([["EXCITATION", "2.98 ms before"], ["INVERSION", "902.98 ms before"]]));
  });
});

describe("what was not used", () => {
  it("is no coil that heard the echo, nor the one that made it", () => {
    const [mprage] = recordingAt(MPRAGE, {});
    expect([mprage.recordedBy, mprage.unused]).toEqual(["Head 64", []]);
    expect(recordingAt(DWI, { t: 0 })[0].unused).toEqual([]);
  });

  it("does not name what had its turn before", () => {
    const [sted] = recordingAt(STED, { y: 0, x: 0 });
    expect(sted.parts.map((part) => [part.id, part.relation])).toContainEqual(["bleach", "BEFORE"]);
    expect(sted.unused).toEqual([]);
  });
});

describe("a routine", () => {
  /** Focused every second frame, by looking at two images nobody kept. */
  const frames = (told: boolean): RecordedLike => {
    const focus = routine(
      "Autofocus",
      ["stage", "camera"],
      {
        where: [{ axis: "t", step: 2 }],
        at: "-2 second",
        duration: "1 second",
        description: "The sharper of two images won.",
        found: [
          of("STAGE", "stage", {
            z: { __typename: "ListValue", axes: ["t"], numbers: [907, 909, 911], unit: "micrometer" },
          }),
        ],
        steps: [
          hold([of("LASER", "red", { power: "1 milliwatt" })], {}, [
            read("camera", { duration: "5 millisecond" }),
          ]),
        ],
      },
    );
    const taken = hold(
      [of("STAGE", "stage", { z: "905 micrometer" })],
      { at: "0 second", duration: "1 second" },
      [read("camera", { at: "0 second", duration: "10 millisecond" })],
    );
    return {
      axisNames: ["t", "y", "x"],
      shape: [5, 64, 64],
      recordedWith: {
        elements: [
          { id: "red", kind: "LASER", label: "640 nm" },
          { id: "stage", kind: "STAGE", label: "Stage" },
          { id: "camera", kind: "CAMERA", label: "Camera" },
        ],
      },
      recording: recording(
        loop(["t"], [block("IN_TURN", told ? [focus, taken] : [taken])], { every: "5 second" }),
      ),
    };
  };

  it("says what took part and what it found, and where it last ran", () => {
    const at = (t: number) => recordingAt(frames(true), { t })[0].routines;
    const [now] = at(2);
    expect(now).toMatchObject({ name: "Autofocus", parts: ["Stage", "Camera"], earlier: null });
    expect(answerText(now.found[0].settings[0])).toBe("909 µm");
    expect(ranText(now)).toBeNull();
    const [before] = at(3);
    expect(answerText(before.found[0].settings[0])).toBe("909 µm");
    expect(ranText(before)).toBe("1 earlier along t");
    expect(ranText(recordingAt(frames(true), {})[0].routines[0])).toBe("only for some of t");
  });

  it("changes nothing of how the data was made", () => {
    const answer = (told: boolean) => {
      const read = recordingAt(frames(told), { t: 2 });
      expect(read).toHaveLength(1);
      const { start, parts, unused, repeats, combined, readout } = read[0];
      return [
        start,
        parts.map(({ name, settings }) => [name, settings.map(answerText)]),
        unused,
        repeats,
        combined,
        readout?.start,
      ];
    };
    expect(answer(true)).toEqual(answer(false));
    expect(answer(true)[1]).toEqual([["Stage", ["905 µm"]]]);
    expect(saysMore(frames(true))).toBe(false);
  });

  it("has a bar of its own in the timing of its turn, and only of that", () => {
    const cycle = (t: number) => {
      const { readout } = recordingAt(frames(true), { t })[0];
      return cycleOf(readout!, { t })?.spans.map((span) => [span.routine, span.start, span.end]);
    };
    expect(cycle(2)).toEqual([
      ["Autofocus", -2, -1],
      [null, 0, 1],
      [null, 0, 0.01],
    ]);
    expect(cycle(3)).toEqual([
      [null, 0, 1],
      [null, 0, 0.01],
    ]);
  });

  it("is told where nobody said what was read", () => {
    const only: RecordedLike = {
      axisNames: ["y", "x"],
      shape: [4, 4],
      recording: recording(routine("Shim", ["magnet"], { steps: [read("coil")] })),
    };
    const [{ readout, routines }] = recordingAt(only, {});
    expect(readout).toBeNull();
    expect(routines.map(({ name, parts }) => [name, parts])).toEqual([["Shim", ["magnet"]]]);
  });

  it("can keep running, and what ran meanwhile is as if it had not", () => {
    const green = read("camera", { into: { c: 0 }, duration: "10 millisecond" });
    const lit = hold([of("LASER", "red", { power: "5 milliwatt" })], {}, [green]);
    const found = {
      z: { __typename: "ListValue" as const, axes: ["t"], numbers: [907, 909], unit: "micrometer" },
    };
    const scan = (locked: boolean): RecordedLike => ({
      axisNames: ["c", "t", "y", "x"],
      shape: [2, 2, 64, 64],
      recording: recording(
        loop(
          ["t"],
          [
            locked
              ? routine("Focus lock", ["stage"], { found: [of("STAGE", "stage", found)] }, [lit])
              : lit,
            read("camera", { into: { c: 1 } }),
          ],
          { how: "IN_TURN", every: "1 second" },
        ),
      ),
    });
    const answer = (locked: boolean) => {
      const [{ parts, start, readout }] = recordingAt(scan(locked), { t: 1, c: 0 });
      return [parts.map(({ id, settings }) => [id, settings.map(answerText)]), start, readout?.start];
    };
    expect(answer(true)).toEqual(answer(false));
    expect(answer(true)).toEqual([[["red", ["5 mW"]]], null, 1]);

    const [lock] = recordingAt(scan(true), { t: 1, c: 0 })[0].routines;
    expect([lock.name, ranText(lock)]).toEqual(["Focus lock", "kept running"]);
    expect(answerText(lock.found[0].settings[0])).toBe("909 µm");
    // The other channel was read without it.
    expect(recordingAt(scan(true), { t: 1, c: 1 })[0].routines).toEqual([]);
  });
});

describe("saysMore", () => {
  it("tells that a newer server said something", () => {
    expect(saysMore(DATASET)).toBe(false);
    const { recording: said } = DATASET;
    const newer = { ...said!, blocks: [...said!.blocks, { __typename: "RecordedWhirl", index: 99, parent: 0, where: [] }] };
    expect(saysMore({ ...DATASET, recording: newer })).toBe(true);
  });
});

describe("secondsText", () => {
  it("is in the unit a time is said in", () => {
    expect([0, 90, 0.0025, 1e-3, 6e-10, 2e-13, -0.9].map(secondsText)).toEqual([
      "0 s",
      "90 s",
      "2.5 ms",
      "1 ms",
      "600 ps",
      "200 fs",
      "-900 ms",
    ]);
  });
});
