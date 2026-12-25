import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import type { AxisValueLike } from "../axisValue";
import { extentOf } from "../axisValue";
import { isSeen, pinned, rangeOf } from "../inView";
import { along, ramp, value } from "../testing";
/* eslint-enable import/first */

const extent = extentOf({ axisNames: ["c", "z", "x"], shape: [2, 11, 2048] });
const power = ramp("z", "2 milliwatt", { stop: "8 milliwatt" });
const pieces: AxisValueLike = {
  __typename: "PiecesValue",
  pieces: [
    { where: [{ axis: "x", start: 0, stop: 1000 }], value: value("1 milliwatt") },
    { where: [{ axis: "x", start: 1000, stop: 1010 }], value: value("50 milliwatt") },
    { where: [{ axis: "x", start: 1010 }], value: value("2 milliwatt") },
  ],
};

describe("what a value came to over what is looked at", () => {
  it("is one number at one place, and the least and the most over a stretch", () => {
    expect(rangeOf(power, extent, { z: { only: [5] } })).toMatchObject({ least: 5, most: 5, unit: "milliwatt" });
    const some = rangeOf(power, extent, { z: { from: 3, to: 8 } });
    expect(some).toMatchObject({ kind: "numbers" });
    expect(some?.kind === "numbers" && [some.least, some.most].map((one) => Number(one.toFixed(3)))).toEqual([3.8, 6.8]);
    expect(rangeOf(power, extent, {})).toMatchObject({ least: 2, most: 8 });
  });

  it("finds a short piece in the middle, and leaves out what is off screen", () => {
    expect(rangeOf(pieces, extent, {})).toMatchObject({ least: 1, most: 50 });
    expect(rangeOf(pieces, extent, { x: { from: 0, to: 900 } })).toMatchObject({ least: 1, most: 1 });
    expect(rangeOf(pieces, extent, { x: { from: 1500, to: 1600 } })).toMatchObject({ least: 2, most: 2 });
  });

  it("goes through a list, says each word once and that some is not known", () => {
    const list = along("z", { numbers: [9, 1, 5, null, 3, 3, 3, 3, 3, 3, 3], unit: "volt" });
    expect(rangeOf(list, extent, { z: { from: 1, to: 2 } })).toMatchObject({ least: 1, most: 5, gaps: false });
    expect(rangeOf(list, extent, {})).toMatchObject({ least: 1, most: 9, gaps: true });
    expect(rangeOf(list, extent, { z: { only: [3] } })).toEqual({ kind: "unknown" });
    const slots = along("c", { texts: ["GFP", "RFP"] });
    expect(rangeOf(slots, extent, { c: { only: [0, 1] } })).toEqual({ kind: "words", words: ["GFP", "RFP"], gaps: false });
  });

  it("knows an array only by its least and most", () => {
    const array: AxisValueLike = { __typename: "LookupValue", dataset: "7", axes: ["x"], unit: "volt", low: 1, high: 4 };
    expect(rangeOf(array, extent, { x: { from: 0, to: 5 } })).toMatchObject({ least: 1, most: 4 });
  });

  it("tells what is looked at, and in one place only", () => {
    const every20th = { z: { first: 0, step: 20, length: 40 } };
    expect(isSeen(every20th, { z: { from: 1, to: 19 } })).toBe(false);
    expect(isSeen(every20th, { z: { from: 1, to: 20 } })).toBe(true);
    expect(isSeen(every20th, { z: { only: [3, 40] }, t: { only: [9] } })).toBe(true);
    expect(pinned({ c: { only: [0, 1] }, z: { only: [3] }, x: { from: 4, to: 4 }, y: { from: 0, to: 9 } })).toEqual({ z: 3, x: 4 });
  });
});
