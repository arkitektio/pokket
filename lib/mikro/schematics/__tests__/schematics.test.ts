import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { CT_SEQUENCED_TILTED, CT_SPIRAL, MR_DWI, MR_MPRAGE, RIG_VOLTAGE_CLAMP } from "../fixtures";
import { buildCtScene, trajectoryOf } from "../ctScene";
import { fitFrame, project, sphereOutline, type Vec3 } from "../iso";
import { buildMrScene } from "../mrScene";
import { buildSequenceLayout } from "../mrSequence";
import { angleText, celsius, degrees, millis } from "../quantity";
import { buildProbeScene } from "../probeScene";
import { buildRigScene, holdingOf } from "../rigScene";
import type { IsoScene } from "../scene";
/* eslint-enable import/first */

const ids = (scene: IsoScene) => scene.shapes.map((shape) => shape.id);
const labelTexts = (scene: IsoScene) => scene.labels.map((label) => label.text);
const styleOf = (scene: IsoScene, id: string) => {
  const shape = scene.shapes.find((candidate) => candidate.id === id);
  return shape?.type === "solid" ? shape.style : undefined;
};

describe("quantity", () => {
  it("reads the backend's pint short form", () => {
    expect(degrees("9 deg")).toBe(9);
    expect(degrees(`${Math.PI / 2} rad`)).toBeCloseTo(90, 9);
    expect(angleText("15 deg")).toBe("15°");
    expect(millis("2.98 ms")).toBeCloseTo(2.98, 9);
    expect(millis("2.3 s")).toBeCloseTo(2300, 9);
    expect(celsius("307.15 K")).toBe("34 °C");
    expect(millis(null)).toBeNull();
  });
});

describe("iso", () => {
  it("a sphere's outline bounds the projected sphere", () => {
    const center: Vec3 = [0.3, -0.2, 0.5];
    const outline = sphereOutline(center, 1, 72);
    const us = outline.map((point) => point[0]);
    const vs = outline.map((point) => point[1]);
    // Sample the sphere itself and compare extents.
    const projected: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      for (let j = 0; j <= 80; j++) {
        const theta = (i / 40) * Math.PI;
        const phi = (j / 80) * Math.PI * 2;
        projected.push(
          project([
            center[0] + Math.sin(theta) * Math.cos(phi),
            center[1] + Math.cos(theta),
            center[2] + Math.sin(theta) * Math.sin(phi),
          ]),
        );
      }
    }
    const extent = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(extent(us)).toBeCloseTo(extent(projected.map((p) => p[0])), 2);
    expect(extent(vs)).toBeCloseTo(extent(projected.map((p) => p[1])), 2);
  });
});

describe("the frame", () => {
  const wide = (text: string, side: "left" | "right" | "middle") =>
    fitFrame([[0, 0], [4, 3]], [{ at: [side === "left" ? 0 : 4, 1], text, side }], { minAspect: 1, maxAspect: 3, padding: 0.3 });

  it("makes room for a name on either side, in a narrow panel", () => {
    const text = "diffraction · 0.48 ms";
    const [left, right] = [wide(text, "left"), wide(text, "right")];
    const needed = (frame: { width: number }) => (text.length * 5.45 * frame.width) / 264;
    expect(-left.x).toBeGreaterThanOrEqual(needed(left) - 0.05);
    expect(right.x + right.width - 4).toBeGreaterThanOrEqual(needed(right) - 0.05);
  });

  it("stays as it is where names fit", () => {
    expect(wide("Cm", "middle")).toEqual(fitFrame([[0, 0], [4, 3]], [], { minAspect: 1, maxAspect: 3, padding: 0.3 }));
  });
});

describe("probe", () => {
  it("shows the probe that recorded this, and counts its contacts", () => {
    const probe = (id: string, read: boolean) => ({ id, name: id, contacts: 384, read, details: [] });
    const scene = buildProbeScene({
      probes: [probe("a", false), probe("b", true)],
      stimulators: [{ id: "s", name: "Stimulator", caption: "50 µA", details: [] }],
    });
    expect(styleOf(scene, "a")).toBe("ghost");
    expect(styleOf(scene, "b")).toBe("solid");
    expect(labelTexts(scene)).toEqual(["384 contacts", "Stimulator · 50 µA"]);
    expect(ids(scene).filter((id) => id.startsWith("b-contact"))).toHaveLength(26);
  });

  it("draws as many contacts as there are, and none nobody counted", () => {
    const drawn = (contacts: number | null) =>
      ids(buildProbeScene({ probes: [{ id: "p", name: "p", contacts, read: true, details: [] }] })).filter((id) => id.includes("contact"));
    expect(drawn(16)).toHaveLength(16);
    expect(drawn(null)).toEqual([]);
  });
});

describe("rig", () => {
  it("draws up to four cells, and says how many more there were", () => {
    const cell = { name: "Pipette", mode: "CURRENT_CLAMP", holdingCurrent: "0 pA" };
    const scene = buildRigScene({ ...RIG_VOLTAGE_CLAMP, name: "Read", others: Array.from({ length: 7 }, () => cell) });
    expect(ids(scene).filter((id) => id.startsWith("cell"))).toEqual(["cell", "cell-2", "cell-3", "cell-4"]);
    expect(labelTexts(scene)).toContain("and 4 more");
  });

  it("hangs every recorded value where it was measured", () => {
    const scene = buildRigScene(RIG_VOLTAGE_CLAMP);
    expect(labelTexts(scene)).toEqual(["VC · -70 mV", "Rs 12 MΩ", "Cm 25 pF", "34 °C"]);
    expect(styleOf(scene, "headstage")).toBe("solid");
    expect(styleOf(scene, "bath")).toBe("tint");
    expect(ids(scene)).toContain("command");
  });

  it("holds the level its mode clamps", () => {
    expect(holdingOf({ mode: "CURRENT_CLAMP", holdingPotential: "-70 mV", holdingCurrent: "-50 pA" })).toBe("-50 pA");
    expect(holdingOf({ mode: "ZERO_CURRENT", holdingCurrent: "0 pA" })).toBeNull();
  });

  it("degrades to context when nothing was recorded", () => {
    const scene = buildRigScene({});
    expect(scene.labels).toEqual([]);
    expect(styleOf(scene, "headstage")).toBe("ghost");
    expect(styleOf(scene, "bath")).toBe("ghost");
    expect(ids(scene)).not.toContain("command");
  });
});

describe("mr", () => {
  it("draws the field, and what was excited", () => {
    const mprage = buildMrScene(MR_MPRAGE);
    expect(ids(mprage)).toContain("b0");
    expect(ids(mprage)).toContain("slab");
    expect(labelTexts(mprage)).toContain("B₀ 3 T · 123.25 MHz");

    const dwi = buildMrScene(MR_DWI);
    // Multiband 3: three slices excited at once.
    expect(ids(dwi).filter((id) => id.startsWith("slice-"))).toHaveLength(3);
    expect(labelTexts(dwi)).toContain("2D slices · MB 3");
  });

  it("no field recorded, no field drawn", () => {
    const scene = buildMrScene({ acquisition: "TWO_D" });
    expect(ids(scene)).not.toContain("b0");
    expect(styleOf(scene, "magnet-side")).toBe("ghost");
  });

  it("lays out an inversion-prepared gradient echo", () => {
    const layout = buildSequenceLayout(MR_MPRAGE)!;
    const paths = layout.paths.map((path) => path.id);
    expect(paths).toContain("inversion");
    expect(paths).not.toContain("refocus");
    expect(paths).toContain("echo");
    expect(layout.rows.map((row) => row.id)).toEqual(["rf", "signal"]);
    expect(layout.spans.map((span) => span.text)).toEqual(["TI 900 ms", "TE 2.98 ms", "TR 2300 ms"]);
    expect(layout.texts.find((text) => text.id === "excite")?.text).toBe("α 9°");
    // TR is broken: the axis is not to one scale.
    expect(layout.spans.find((span) => span.id === "tr")?.breakAt).toBeDefined();
    // Events in time order.
    const x = (id: string) => layout.paths.find((path) => path.id === id)!.points[20][0];
    expect(x("inversion")).toBeLessThan(x("excite"));
    expect(x("excite")).toBeLessThan(x("next"));
  });

  it("lays out a diffusion spin-echo EPI", () => {
    const layout = buildSequenceLayout(MR_DWI)!;
    const paths = layout.paths.map((path) => path.id);
    expect(layout.rows.map((row) => row.id)).toEqual(["rf", "grad", "signal"]);
    expect(paths).toContain("refocus");
    expect(paths.filter((id) => id.startsWith("echo-"))).toHaveLength(5);
    expect(paths).toEqual(expect.arrayContaining(["diff-1", "diff-2"]));
    expect(paths).not.toContain("inversion");
  });

  it("draws no diagram when no timing was recorded, and no TR without one", () => {
    expect(buildSequenceLayout({ fieldStrength: "3 T" })).toBeNull();
    const layout = buildSequenceLayout({ echoTime: "30 ms", sequence: ["SPIN_ECHO"] })!;
    expect(layout.spans.map((span) => span.id)).toEqual(["te"]);
    expect(layout.paths.map((path) => path.id)).not.toContain("next");
    expect(layout.width).toBeLessThanOrEqual(100);
  });
});

describe("ct", () => {
  it("spaces the helix by the pitch", () => {
    const turnSpacing = (pitch: number) => {
      const [helix] = trajectoryOf("SPIRAL", pitch);
      // z advance over one turn (32 samples per turn).
      return helix[32][2] - helix[0][2];
    };
    expect(turnSpacing(1.5) / turnSpacing(1)).toBeCloseTo(1.5, 6);
    expect(trajectoryOf("SEQUENCED", null)).toHaveLength(4);
    expect(trajectoryOf("STATIONARY", null)).toEqual([]);
    expect(trajectoryOf(null, 1)).toEqual([]);
  });

  it("draws the tube, the fan and the trajectory that were recorded", () => {
    const scene = buildCtScene(CT_SPIRAL);
    expect(ids(scene)).toEqual(expect.arrayContaining(["fan", "central-ray", "trajectory-0"]));
    expect(styleOf(scene, "tube")).toBe("solid");
    expect(labelTexts(scene)).toEqual(expect.arrayContaining(["120 kV · 200 mA", "SID 1085.6 mm", "spiral · pitch 1"]));
    // A tilt of 0 is not worth a label.
    expect(labelTexts(scene).some((text) => text.startsWith("tilt"))).toBe(false);
  });

  it("tilts the gantry by the recorded angle", () => {
    const scene = buildCtScene(CT_SEQUENCED_TILTED);
    expect(labelTexts(scene)).toContain("tilt 15°");
    const upright = buildCtScene({ ...CT_SEQUENCED_TILTED, gantryTilt: "0 deg" });
    const face = (s: IsoScene) => s.shapes.find((shape) => shape.id === "gantry-face");
    expect(face(scene)).not.toEqual(face(upright));
  });

  it("degrades to context when nothing was recorded", () => {
    const scene = buildCtScene({});
    expect(scene.labels).toEqual([]);
    expect(ids(scene)).not.toContain("fan");
    expect(styleOf(scene, "tube")).toBe("ghost");
  });
});
