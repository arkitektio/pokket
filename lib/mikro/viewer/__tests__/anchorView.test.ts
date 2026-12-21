import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));
import { inView, layerCoverage, partitionAnchors } from "../anchorView";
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

describe("which anchors are about what is showing", () => {
  const at = layerCoverage(layer(), { z: 3, t: 2 });

  it("matches the pinned channel, the stepped z and t, and any x or y", () => {
    expect(inView({ c: 1 }, [at]).satisfied).toBe(true);
    expect(inView({ c: 1, t: 4, z: 3 }, [at]).satisfied).toBe(true); // t step 2: position 2 is index 4
    expect(inView({ x: 100, y: 7 }, [at]).satisfied).toBe(true);
    expect(inView({}, [at]).satisfied).toBe(true);
    expect(inView(null, [at]).satisfied).toBe(true);
  });

  it("leaves out another channel, timepoint, or an axis the dataset lacks", () => {
    expect(inView({ c: 0 }, [at]).satisfied).toBe(false);
    expect(inView({ t: 2 }, [at]).satisfied).toBe(false);
    expect(inView({ w: 0 }, [at]).satisfied).toBe(false);
    expect(inView({ c: "x" }, [at]).satisfied).toBe(false);
  });

  it("counts a lens drawn as several channels where any of them shows", () => {
    const other = layerCoverage(layer({ pins: new Map([[0, 0]]) }), { z: 3, t: 2 });
    const { active, hidden } = partitionAnchors(
      [{ id: "a", coordinates: { c: 0 } }, { id: "b", coordinates: { c: 1 } }, { id: "c", coordinates: { c: 2 } }],
      [at, other],
    );
    expect(active.map((anchor) => anchor.id)).toEqual(["a", "b"]);
    expect(hidden[0].why).toBe("c 2 (showing 1)");
  });

  it("reads an RGB layer's three channels", () => {
    const rgb = layerCoverage(layer({ paint: { kind: "rgb", channel: 0, indices: [0, 1, 2] } as ViewerLayer["paint"] }), { z: 0, t: 0 });
    expect(inView({ c: 2 }, [rgb]).satisfied).toBe(true);
  });
});
