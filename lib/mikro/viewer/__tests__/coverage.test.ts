import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));
import { layerCoverage, recordingPlaces, recordingView } from "../coverage";
import type { ViewerLayer } from "../model";

// c, t, z, y, x: channel pinned at 1, t and z stepped.
const layer = (over: Partial<ViewerLayer> = {}): ViewerLayer =>
  ({
    id: "l:1",
    source: "l",
    lensId: "lens",
    name: "Image · DAPI",
    axisNames: ["c", "t", "z", "y", "x"],
    x: 4,
    y: 3,
    z: { axis: 2, start: 0, step: 1, count: 10 },
    t: { axis: 1, start: 0, step: 2, count: 5 },
    pins: new Map([[0, 1]]),
    paint: { kind: "ramp" },
    ...over,
  }) as unknown as ViewerLayer;

describe("what of a dataset is showing", () => {
  const at = layerCoverage(layer(), { z: 3, t: 2 });

  it("is the pinned channel at the stepped z and t, x and y left open", () => {
    // t steps by 2: position 2 is index 4.
    expect(recordingPlaces([at], null).map((place) => place.at)).toEqual([{ z: 3, t: 4, c: 1 }]);
  });

  it("is one place per channel where a lens is drawn as several, by their names", () => {
    const other = layerCoverage(layer({ pins: new Map([[0, 0]]) }), { z: 3, t: 2 });
    const named = { axis: "c", names: new Map([[0, "DAPI"], [1, "GFP"]]) };
    expect(recordingPlaces([at, other], named).map(({ channel, label }) => [channel, label])).toEqual([[0, "DAPI"], [1, "GFP"]]);
    expect(recordingView([at, other]).c).toEqual({ only: [0, 1] });
  });

  it("is three channels of an RGB layer", () => {
    const rgb = layerCoverage(layer({ paint: { kind: "rgb", channel: 0, indices: [0, 1, 2] } as ViewerLayer["paint"] }), { z: 0, t: 0 });
    expect(recordingPlaces([rgb], null).map(({ channel }) => channel)).toEqual([0, 1, 2]);
  });
});
