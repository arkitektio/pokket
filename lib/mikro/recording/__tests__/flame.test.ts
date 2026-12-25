import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { recordingAt, type RecordedLike } from "../recordingAt";
import { flameOf, type Bar, type Flame } from "../flame";
import { along, block, hold, loop, of, read, recording, routine } from "../testing";
import { knownAxes } from "../turn";
/* eslint-enable import/first */

const flame = (root: Parameters<typeof recording>[0], more: Partial<RecordedLike> = {}, at = {}): Flame | null => {
  const dataset: RecordedLike = { axisNames: ["t", "c", "y", "x"], shape: [10, 2, 64, 64], recording: recording(root), ...more };
  const [answer] = recordingAt(dataset, at);
  return flameOf(answer.readout!.read, at, knownAxes(dataset));
};
/** Which block, how much of what it is in, in percent, and how long in all. */
const said = (bars: readonly Bar[]): unknown[] =>
  bars.map(({ block, start, share, total, below }) => [
    block,
    Math.round(start * 100),
    Math.round(share * 100),
    Number(total.toPrecision(6)),
    ...(below.length > 0 ? [said(below)] : []),
  ]);

describe("where the time of a recording went", () => {
  it("has one bar for all turns of a loop, and leaves open what nobody said", () => {
    const answer = flame(
      loop(["t"], [loop(["y"], [read("pmt", { gives: ["x"], duration: "1 millisecond" })], { every: "2 millisecond" })], {
        every: "1 second",
      }),
    );
    expect(said(answer!.bars)).toEqual([[0, 0, 100, 10, [[1, 0, 13, 1.28, [[2, 0, 50, 0.64]]]]]]);
    expect(answer!.bars[0].turns).toBe(10);
    expect(answer!.total).toBeCloseTo(10);
    expect(answer!.recorded).toBeCloseTo(0.64);
  });

  it("puts channels made one after another beside each other, and marks the one asked about", () => {
    const channel = (c: number, at: string, duration: string) =>
      hold([of("LASER", `l${c}`, { power: "1 milliwatt", wavelength: `${488 + c} nanometer` })], { at, duration }, [
        read("camera", { into: { c }, duration }),
      ]);
    const answer = flame(
      block("IN_TURN", [channel(0, "0 second", "100 millisecond"), channel(1, "150 millisecond", "50 millisecond")]),
      {},
      { c: 1 },
    );
    expect(said(answer!.bars)).toEqual([[1, 0, 50, 0.1], [3, 75, 25, 0.05]]);
    expect(answer!.bars.map(({ asked, reads, light }) => [asked, reads, light?.nm])).toEqual([
      [false, true, 488],
      [true, true, 489],
    ]);
    expect(answer!.recorded).toBeCloseTo(0.15);
  });

  it("has one bar for what ran at the same time: that asked about", () => {
    const both = loop(
      ["t"],
      [block("TOGETHER", [read("a", { into: { c: 0 }, duration: "1 second" }), read("b", { into: { c: 1 }, duration: "1 second" })])],
      { every: "4 second" },
    );
    const [frames] = flame(both, {}, { c: 1 })!.bars;
    expect(frames.below.map(({ parts, alongside }) => [parts, alongside])).toEqual([[["b"], 1]]);
    expect(flame(both, {}, { c: 1 })!.recorded).toBeCloseTo(10);
  });

  it("counts no pulses nobody counted", () => {
    const answer = flame(
      loop(["t"], [loop(["y"], [loop([], [read("apd", { gives: ["x"], duration: "6 nanosecond" })], { name: "pulse", every: "25 nanosecond" })], { every: "2 millisecond" })], {
        every: "1 second",
      }),
    );
    expect(said(answer!.bars)).toEqual([[0, 0, 100, 10, [[1, 0, 13, 1.28]]]]);
    expect(answer!.recorded).toBeNull();
  });

  it("works out a turn from when the first and the last began", () => {
    const starts = along("t", { numbers: Array.from({ length: 10 }, (_, t) => t * 3), unit: "second" });
    const answer = flame(loop(["t"], [read("camera", { duration: "1 second" })], { starts }));
    expect(answer!.bars[0].one).toBeCloseTo(3);
    expect(answer!.total).toBeCloseTo(30);
  });

  it("has a bar for a routine, and none for its steps", () => {
    const answer = flame(
      block("IN_TURN", [
        routine("autofocus", ["stage"], { duration: "1 second", steps: [hold([of("STAGE", "stage")], { duration: "1 second" })] }),
        read("camera", { duration: "3 second" }),
      ]),
    );
    expect(answer!.bars.map(({ routine: name, share }) => [name, share])).toEqual([["autofocus", 0.25], [null, 0.75]]);
    expect(answer!.bars.map(({ follows }) => follows)).toEqual([false, true]);
  });

  it("is nothing where nobody said a time, or only one", () => {
    expect(flame(loop(["t"], [read("camera")]))).toBeNull();
    expect(flame(read("camera", { duration: "1 second" }))).toBeNull();
  });
});
