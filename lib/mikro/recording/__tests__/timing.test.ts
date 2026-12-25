import { expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { KnownBy } from "@/lib/mikro/api/graphql";
import { recordingAt } from "../recordingAt";
import { hold, loop, of, read, recording } from "../testing";
import { cycleOf } from "../timing";
/* eslint-enable import/first */

it("shows a source's pulses where they are said, not that its power was held around them", () => {
  const pulse = (part: string, at: string, duration: string) => hold([of("LASER", part)], { at, duration });
  const [{ readout }] = recordingAt(
    {
      axisNames: ["y", "x"],
      shape: [4, 4],
      recording: recording(
        hold([of("LASER", "excite", { intensity: 0.03 }), of("LASER", "deplete", { intensity: 0.9 }), of("LASER", "steady", { intensity: 1 })], {}, [
          loop([], [
            pulse("excite", "-200 picosecond", "100 picosecond"),
            pulse("deplete", "0 second", "1 nanosecond"),
            read("apd", { at: "1 nanosecond", duration: "6 nanosecond" }),
          ], { name: "pulse" }),
        ]),
      ),
    },
    {},
  );
  const bars = cycleOf(readout!, {})!.spans.map(({ parts, start, end }) => [parts[0], Math.round(start * 1e12), Math.round(end * 1e12)]);
  expect(bars).toEqual([
    ["steady", -200, 7000],
    ["excite", -200, -100],
    ["deplete", 0, 1000],
    ["apd", 1000, 7000],
  ]);
});

it("says which pulse was only assumed, and why", () => {
  const guess = { __typename: "ConstantValue" as const, quantity: "650 picosecond", knownBy: KnownBy.Assumed, reason: "an application note" };
  const [{ readout }] = recordingAt(
    {
      axisNames: ["y", "x"],
      shape: [4, 4],
      recording: recording(
        loop([], [
          hold([of("LASER", "excite", { intensity: 0.03 })], { at: "0 second", duration: "100 picosecond" }),
          hold([of("LASER", "deplete", { intensity: 0.9 })], { at: "0 second", duration: guess }),
          read("apd", { at: "1 nanosecond", duration: "6 nanosecond" }),
        ], { name: "pulse" }),
      ),
    },
    {},
  );
  const bars = cycleOf(readout!, {})!.spans.map(({ parts, assumed }) => [parts[0], assumed]);
  expect(bars).toEqual([
    ["excite", null],
    ["deplete", "an application note"],
    ["apd", null],
  ]);
});

/** A confocal's channels, read together at every pixel, of which nobody said how long it took. */
const scan = (picture: string | null, more: Parameters<typeof hold>[2] = []) => {
  const lines = loop(["y"], [loop(["x"], [read("one", { gives: [], into: { c: 0 } }), read("two", { gives: [], into: { c: 1 } })], { how: "TOGETHER" })]);
  const dataset = {
    axisNames: ["t", "c", "y", "x"],
    shape: [3, 2, 4, 4],
    recording: recording(
      hold([of("LASER", "blue", { intensity: 0.1 })], {}, [
        ...more,
        loop(["t"], [picture ? hold([of("SCANNER", "mirrors", { zoom: 2 })], { duration: picture }, [lines]) : lines]),
      ]),
    ),
  };
  const at = { t: 1, c: 0, y: 1, x: 1 };
  return cycleOf(recordingAt(dataset, at)[0].readout!, at);
};

it("goes one loop further out where nobody said how long a pixel took", () => {
  const cycle = scan("997 millisecond")!;
  expect(cycle.turn.block.over?.map(({ axis }) => axis)).toEqual(["t"]);
  expect(cycle.spans.map(({ parts, asked, start, end }) => [parts[0], asked, start, end])).toEqual([
    ["blue", false, 0, 0.997],
    ["mirrors", false, 0, 0.997],
    ["one", true, 0, 0.997],
    ["two", false, 0, 0.997],
  ]);
  expect(cycle.reads).toHaveLength(2);
});

it("has nothing to draw where nobody said how long anything took, or only something else did", () => {
  expect(scan(null)).toBeNull();
  const bleached = hold([of("LASER", "strong", { intensity: 1 })], { at: "0 second", duration: "2 second" });
  expect(scan(null, [bleached])).toBeNull();
});

it("is only of this read where nobody said when the others of the turn were", () => {
  const shot = (c: number, duration: string) => hold([of("LASER", `line ${c}`, { intensity: 0.1 })], {}, [read("camera", { into: { c }, duration })]);
  const dataset = {
    axisNames: ["c", "y", "x"],
    shape: [2, 4, 4],
    recording: recording(hold([of("STAGE", "stage", { x: "1 micrometer" })], { how: "IN_TURN" }, [shot(0, "100 millisecond"), shot(1, "300 millisecond")])),
  };
  const drawn = (c: number) => {
    const cycle = cycleOf(recordingAt(dataset, { c })[0].readout!, { c })!;
    return [cycle.alone, ...cycle.spans.map(({ parts, start, end }) => [parts[0], start, end])];
  };
  expect(drawn(0)).toEqual([true, ["line 0", 0, 0.1], ["camera", 0, 0.1]]);
  expect(drawn(1)).toEqual([true, ["line 1", 0, 0.3], ["camera", 0, 0.3]]);
});
