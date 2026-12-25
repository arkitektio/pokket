import { expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import type { AxisType } from "@/lib/mikro/api/graphql";
import { recordingAt } from "../recordingAt";
import { hold, loop, raw, read, reconstruction, recording } from "../testing";
import { channelsOf, knownAxes, turnName, turnsAround } from "../turn";
/* eslint-enable import/first */

type Tree = Parameters<typeof recording>[0];
const KINDS: Record<string, `${AxisType}`> = {
  t: "TIME", c: "CHANNEL", z: "SPACE", y: "SPACE", x: "SPACE", λ: "SPECTRUM", τ: "MICROTIME", m: "INDEX",
};

/** What a turn is called in a dataset of these axes, each 4 long unless it is said. */
const named = (axes: string, tree: Tree, { kinds = true, sizes = {} as Record<string, number>, out = 0 } = {}) => {
  const axisNames = [...axes];
  const dataset = {
    axisNames,
    shape: axisNames.map((axis) => sizes[axis] ?? 4),
    intrinsicSystem: kinds ? { axes: axisNames.map((name) => ({ name, type: KINDS[name] })) } : null,
    recording: recording(tree),
  };
  const { read: made } = recordingAt(dataset, {})[0].readout!;
  return turnName(turnsAround(made)[out], made, knownAxes(dataset));
};
const point = read("pmt", { gives: [] });
const camera = read("camera");

it.each<[string, string, Tree]>([
  ["pixel", "yx", loop(["y"], [loop(["x"], [point])])],
  ["voxel", "zyx", loop(["z"], [loop(["y"], [loop(["x"], [point])])])],
  ["line", "yx", loop(["y"], [read("array", { gives: ["x"] })])],
  ["plane", "zyx", loop(["z"], [camera])],
  ["plane", "tzyx", loop(["t", "z"], [camera])],
  ["frame", "tyx", loop(["t"], [camera])],
  ["volume", "tzyx", loop(["t"], [read("tube", { gives: ["z", "y", "x"] })])],
  ["time point", "t", loop(["t"], [point])],
  ["channel", "cyx", loop(["c"], [camera])],
  ["wavelength", "λyx", loop(["λ"], [camera])],
  ["time bin", "τyx", loop(["τ"], [camera])],
  ["frame", "tcyx", loop(["t", "c"], [camera])],
  ["step along m", "myx", loop(["m"], [camera])],
])("calls a turn one %s, over %s", (name, axes, tree) => {
  expect(named(axes, tree)).toBe(name);
});

it("does not call it a voxel where there was only one plane", () => {
  expect(named("zyx", loop(["y"], [loop(["x"], [point])]), { sizes: { z: 1 } })).toBe("pixel");
});

it("calls a loop over none of the axes what it is called", () => {
  expect(named("yx", loop(["x"], [loop([], [point], { name: "pulse" })]))).toBe("pulse");
});

it("goes by what came of the axes that were read", () => {
  const axes = [raw("ky", 4, ["y"]), raw("kx", 4, ["x"])];
  expect(named("zyx", loop(["z"], [reconstruction(axes, [read("coil", { gives: ["ky", "kx"] })])]))).toBe("plane");
  expect(named("yx", reconstruction(axes, [loop(["ky"], [read("coil", { gives: ["kx"] })])]))).toBe("step along ky");
});

it("only says along which axis where nobody gave it a kind", () => {
  expect(named("yx", loop(["x"], [point]), { kinds: false })).toBe("step along x");
});

it("has no name where nothing repeats", () => {
  expect(named("yx", hold([], {}, [camera]))).toBeNull();
});

it("counts what the loops in between went through, further out", () => {
  const scan = loop(["t", "z"], [loop(["y"], [loop(["x"], [point])])]);
  expect([0, 1, 2].map((out) => named("tzyx", scan, { out }))).toEqual(["voxel", "line", "plane"]);
});

it("says of which channels several reads were", () => {
  const axisNames = ["c", "y", "x"];
  const of = (into: number[], size: number) => {
    const dataset = {
      axisNames,
      shape: [size, 4, 4],
      intrinsicSystem: { axes: axisNames.map((name) => ({ name, type: KINDS[name] })) },
      recording: recording(loop([], into.map((c) => read("camera", { into: { c } })), { name: "all" })),
    };
    return channelsOf(turnsAround(recordingAt(dataset, { c: into[0] })[0].readout!.read)[0].inside, knownAxes(dataset));
  };
  expect(of([0, 1, 2, 3], 4)).toBe("all 4 channels");
  expect(of([0, 1], 4)).toBe("2 channels");
  expect(of([0], 1)).toBeNull();
});
