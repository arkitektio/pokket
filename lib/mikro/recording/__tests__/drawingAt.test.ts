import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { buildCtScene } from "../../schematics/ctScene";
import { buildEmScene, inspectEm } from "../../schematics/emScene";
import type { IsoScene } from "../../schematics/scene";
import { buildProbeScene } from "../../schematics/probeScene";
import { buildRigScene } from "../../schematics/rigScene";
import { buildSequenceLayout } from "../../schematics/mrSequence";
import { ElectrodeType, KnownBy } from "@/lib/mikro/api/graphql";
import type { InstrumentPart, InstrumentWay } from "../recorded";
import { answerText, recordingAt, type RecordedLike } from "../recordingAt";
import { buildLightPath } from "../../schematics/lightpath/lightPathModel";
import { CONFOCAL, CT_SLICES, DWI, FIB_SEM, MPRAGE, PATCHED, PROJECTIONS, SIM, STED, STEM, TILT_SERIES } from "../recorded.fixtures";
import { block, hold, loop, of, raw, read, reconstruction, recording } from "../testing";
import { drawingKey, drawingsAt, type Drawing } from "../drawingAt";
/* eslint-enable import/first */

const draw = <K extends Drawing["kind"]>(kind: K, dataset: RecordedLike, at: Record<string, number> = {}) => {
  const [drawing] = drawingsAt(dataset, recordingAt(dataset, at)[0], at);
  if (drawing?.kind !== kind) throw new Error(`expected a drawing of ${kind}`);
  return drawing as Extract<Drawing, { kind: K }>;
};
const texts = (scene: IsoScene) => scene.labels.map((label) => label.text);
const styleOf = (scene: IsoScene, id: string) => {
  const shape = scene.shapes.find((one) => one.id === id);
  return shape?.type === "solid" ? shape.style : undefined;
};

describe("a light path from its recording", () => {
  const labels = (c: number) => draw("light", CONFOCAL, { c, z: 0 }).path.elements.map((one) => one.label);

  it("has what each channel used, a wheel standing for the filter it had in the beam", () => {
    expect(labels(0)).toEqual(["405 nm", "Dichroic", "Galvo", "Plan Apo 60x", "Stage", "Pinhole", "450/50", "PMT"]);
    expect(labels(1)).toEqual(["561 nm", "Dichroic", "Galvo", "Plan Apo 60x", "Stage", "Pinhole", "600/50", "HyD"]);
  });

  it("is coloured by the laser on the way in and the filter on the way out", () => {
    const { beams, epi } = buildLightPath(draw("light", CONFOCAL, { c: 0, z: 0 }).path);
    const nm = (from: string, to: string) => beams.find((beam) => beam.from === from && beam.to === to)?.nm;
    expect(nm("obj", "stage")).toBeCloseTo(405);
    expect(nm("stage", "obj")).toBeNull();
    expect(nm("wheel", "pmt")).toBeCloseTo(450);
    expect(epi).toBe(true);
  });

  it("says how each piece was set there", () => {
    const { elements } = draw("light", CONFOCAL, { c: 0, z: 9 }).path;
    const said = (id: string) => Object.fromEntries(elements.find((one) => one.id === id)!.details.map((d) => [d.label, d.value]));
    expect(said("l405").power).toBe("14 mW");
    expect(said("wheel")).toMatchObject({ "slot of Emission wheel": "1", passes: "425 nm – 475 nm" });
    expect(said("stage")).toMatchObject({ carries: "Dish", temperature: "37 °C" });
  });

  it("marks what a part is only assumed to be, and why", () => {
    const pulse = { of: "pulse_width", knownBy: KnownBy.Assumed, reason: "an application note" };
    const { elements } = draw("light", {
      axisNames: ["y", "x"],
      shape: [4, 4],
      recordedWith: {
        elements: [{ id: "sted", kind: "LASER", nominal: { wavelength: "775 nm", pulseWidth: "650 ps", basis: [pulse] } }, { id: "camera", kind: "CAMERA" }],
      },
      recording: recording(hold([of("LASER", "sted", { power: "1 milliwatt" })], {}, [read("camera")])),
    }).path;
    expect(elements[0].details).toEqual([
      { label: "power", value: "1 mW" },
      { label: "sold as", value: "775 nm" },
      { label: "pulse length", value: "650 ps · assumed: an application note" },
    ]);
  });

  it("tells what a laser can be tuned over from what it was tuned to", () => {
    const range = { of: "tunable", knownBy: KnownBy.Assumed, reason: "the maker's flyer" };
    const { elements } = draw("light", {
      axisNames: ["y", "x"],
      shape: [4, 4],
      recordedWith: {
        elements: [{ id: "wll", kind: "LASER", nominal: { tunable: { min: "470 nm", max: "670 nm" }, basis: [range] } }, { id: "camera", kind: "CAMERA" }],
      },
      recording: recording(hold([of("LASER", "wll", { wavelength: "488 nanometer" })], {}, [read("camera")])),
    }).path;
    expect(elements[0].details).toEqual([
      { label: "wavelength", value: "488 nm" },
      { label: "can be tuned over", value: "470 nm – 670 nm · assumed: the maker's flyer" },
    ]);
  });

  it("tells what a detector can do from what it did", () => {
    const details = (c: number, id: string) =>
      draw("light", CONFOCAL, { c, z: 0 }).path.elements.find((one) => one.id === id)!.details;
    expect(details(0, "pmt")).toContainEqual({ label: "only works by", value: "integrating" });
    expect(details(1, "hyd")).toContainEqual({ label: "can work by", value: "integrating, counting" });
    expect(details(1, "hyd")).toContainEqual({ label: "mode", value: "COUNTING" });
  });

  it("says what each beam was for, and marks the one that bleached before", () => {
    const { path } = draw("light", STED, { y: 1, x: 1 });
    expect(path.elements.map((one) => [one.id, one.when])).toEqual([
      ["l640", null],
      ["l775", null],
      ["bleach", "before"],
      ["sample", null],
      ["apd", null],
    ]);
    expect(path.edges.map((edge) => edge.note)).toEqual([
      "excitation",
      "depletion",
      "emission",
      "manipulation · before",
    ]);
    const { beams } = buildLightPath(path);
    expect(beams.filter((beam) => beam.faint).map((beam) => beam.from)).toEqual(["bleach"]);
  });

  it("keeps a way two lasers took in the colour of the one that was on", () => {
    const nominal = (nm: number) => ({ nominal: { wavelength: `${nm} nm` } });
    const elements = [
      { id: "violet", kind: "LASER", ...nominal(405) },
      { id: "yellow", kind: "LASER", ...nominal(561) },
      { id: "mirror", kind: "MIRROR" },
      { id: "obj", kind: "OBJECTIVE" },
      { id: "cells", kind: "SAMPLE" },
      { id: "cam", kind: "CAMERA" },
    ];
    const edges = ["violet>mirror", "yellow>mirror", "mirror>obj", "obj>cells", "cells>obj", "obj>cam"].map(
      (way) => ({ kind: "LIGHT", source: way.split(">")[0], target: way.split(">")[1], roles: way.startsWith("cells") || way.endsWith("cam") ? ["EMISSION"] : ["EXCITATION", "ACTIVATION"] }),
    );
    const frames = (violet: string): RecordedLike => ({
      axisNames: ["t", "y", "x"],
      shape: [9, 8, 8],
      recordedWith: { elements, edges } as RecordedLike["recordedWith"],
      recording: recording(
        loop(["t"], [
          block("IN_TURN", [
            hold([of("LASER", "violet", { power: violet })], { duration: "5 millisecond", role: "ACTIVATION" }),
            hold([of("LASER", "yellow", { power: "40 milliwatt" })], {}, [read("cam")]),
          ]),
        ]),
      ),
    });
    const { path } = draw("light", frames("1 milliwatt"), { t: 1 });
    expect(path.elements.map((one) => one.id)).toEqual(["violet", "yellow", "mirror", "obj", "cells", "cam"]);
    const { beams } = buildLightPath(path);
    const into = (from: string) => beams.find((beam) => beam.from === from && beam.phase === "illumination");
    expect(into("violet")).toMatchObject({ faint: true });
    expect(into("violet")!.nm).toBeCloseTo(405);
    expect(into("mirror")).toMatchObject({ faint: false });
    expect(into("mirror")!.nm).toBeCloseTo(561);
    // One that was at nothing did not shine either.
    expect(draw("light", frames("0 milliwatt"), { t: 1 }).path.elements.map((one) => one.id)).not.toContain("violet");
  });

  it("is drawn for an image calculated from several pictures as for one", () => {
    expect(draw("light", SIM, { z: 0 }).path.elements.map((one) => one.id)).toEqual(["l488", "grating", "obj", "sample", "cam"]);
  });

  it("is one drawing for two positions only while nothing in it differs", () => {
    const key = (at: Record<string, number>) => drawingKey(draw("light", CONFOCAL, at));
    expect(key({ c: 1, z: 0 })).toBe(key({ c: 1, z: 5 }));
    expect(key({ c: 0, z: 0 })).not.toBe(key({ c: 0, z: 5 }));
  });
});

describe("an MR sequence from its recording", () => {
  it("draws the steps that were played", () => {
    const { state, parts } = draw("mr", MPRAGE);
    expect(state).toMatchObject({ fieldStrength: "3 T", imagingFrequency: "123.25 MHz", inversionTime: "900 ms", echoTime: "2.98 ms", flipAngle: "9°" });
    expect(state).toMatchObject({ acquisition: "THREE_D", inPlaneAcceleration: 2, phaseEncoding: { axis: "y", reversed: false }, sliceEncoding: { axis: "z" } });
    expect(state).toMatchObject({ sequenceName: "tfl3d1_16ns", sequence: ["GRADIENT_RECALLED", "INVERSION_RECOVERY"] });
    const layout = buildSequenceLayout(state)!;
    expect(layout.spans.map((span) => span.text)).toEqual(["TI 900 ms", "TE 2.98 ms", "TR 2300 ms"]);
    const drawn = layout.paths.map((path) => path.id);
    expect(drawn).toEqual(expect.arrayContaining((state.steps ?? []).map((step) => step.id)));
    expect(state.steps?.map((step) => [step.kind, step.preparation ?? step.spoiling, step.at])).toEqual([
      ["PREPARE", "INVERSION", "-900 ms"],
      // Nobody said when.
      ["PREPARE", "FAT_SUPPRESSION", null],
      ["EXCITE", null, "0 ms"],
      ["READ", null, "2.98 ms"],
      ["SPOIL", "RF_AND_GRADIENT", null],
    ]);
    // The one coil had a flip angle per pulse.
    const angles = parts.filter((part) => part.rows.some((row) => row.label === "flip angle"));
    expect(angles.map((part) => [part.title, part.kind])).toEqual([
      ["inversion", "Body"],
      ["excitation", "Body"],
    ]);
    // It was set to none of them, so the coil itself is not said to have one.
    expect(angles[1].rows).toContainEqual({ label: "flip angle", value: "9° · stated" });
    expect(parts.find((part) => part.id === "part-gradients")).toMatchObject({ title: "Gradient coils", kind: "gradient coils" });
  });

  it("follows what changed from one volume to the next", () => {
    const at = (t: number) => draw("mr", DWI, { t }).state;
    expect(at(0).diffusion?.bValue).toBe("0 s/mm²");
    expect(at(1).diffusion).toEqual({ bValue: "1000 s/mm²", direction: [0.7, 0.1, 0.7] });
    const text = buildSequenceLayout(at(2))!.texts.map((one) => one.text);
    expect(text).toEqual(expect.arrayContaining(["b 2000 s/mm²", "×96"]));
    // The middle of the frequencies was the 33rd line of the train; the slices are in the repetition.
    expect(at(1)).toMatchObject({ echoTime: "89 ms", repetitionTime: "3200 ms", multibandFactor: 3 });
    expect(at(1)).toMatchObject({ acquisition: "TWO_D", phaseEncoding: { axis: "y", reversed: true } });
  });

  it("reads a header that only had its times", () => {
    const pulse = of("COIL", "body");
    const lines = reconstruction([raw("ky", 64, ["y"]), raw("kx", 64, ["x"])], [
      loop([], [
        hold([pulse], { role: "EXCITATION", at: "0 millisecond", stated: [["FLIP_ANGLE", "body", "77 degree"]] }),
        read("head", { gives: ["ky", "kx"], at: "30 millisecond" }),
      ], { name: "repetition", every: "2 second" }),
    ]);
    const set = hold([of("CONSOLE", "scanner", { echo_train_length: 64 })], {}, [lines]);
    const { state } = draw("mr", { ...DWI, recording: recording(set) }, { t: 0 });
    expect(state).toMatchObject({ echoTime: "30 ms", repetitionTime: "2000 ms", flipAngle: "77°", inversionTime: null });
    expect(state).toMatchObject({ acquisition: "TWO_D", phaseEncoding: { axis: "y" }, sliceEncoding: null });
    expect(state.steps?.find(({ kind }) => kind === "READ")?.echoTrainLength).toBe(64);
  });

  it("gives every readout its own echo time, inside the panel", () => {
    const layout = buildSequenceLayout({
      steps: [
        { id: "a", kind: "EXCITE" },
        { id: "r1", kind: "READ", at: "5 ms" },
        { id: "r2", kind: "READ", at: "12 ms" },
        { id: "r3", kind: "READ", at: "20 ms" },
      ],
    })!;
    expect(layout.spans.map((span) => span.text)).toEqual(["TE1 5 ms", "TE2 12 ms", "TE3 20 ms"]);
    expect(new Set(layout.spans.map((span) => span.y)).size).toBe(3);
    expect(Math.max(...layout.paths.flatMap((path) => path.points.map(([x]) => x)))).toBeLessThanOrEqual(100);
  });
});

describe("an electron microscope from its recording", () => {
  it("tilts the stage as it was tilted, and leaves out nothing", () => {
    const { state } = draw("em", TILT_SERIES, { t: 0 });
    const scene = buildEmScene(state);
    expect(texts(scene)).toEqual(expect.arrayContaining(["300 kV", "Δf -3.5 µm", "tilt -60° · 80 K", "20 eV", "3 e⁻/Å²"]));
    expect(styleOf(scene, "vpp")).toBe("ghost");
    const upright = buildEmScene(draw("em", TILT_SERIES, { t: 20 }).state);
    const section = (one: IsoScene) => one.shapes.find((shape) => shape.id === "specimen");
    expect(section(scene)).not.toEqual(section(upright));
    const parts = TILT_SERIES.recordedWith!.elements.map((part) => part.id);
    expect(inspectEm(state).map((one) => one.id)).toEqual(["mode", ...parts, "specimen"]);
  });

  it("shows the detector that recorded the channel", () => {
    const scene = (c: number) => buildEmScene(draw("em", STEM, { c }).state);
    expect([styleOf(scene(0), "haadf"), styleOf(scene(0), "bf")]).toEqual(["solid", "ghost"]);
    expect([styleOf(scene(1), "haadf"), styleOf(scene(1), "bf")]).toEqual(["ghost", "solid"]);
  });

  it("points the ion column at the block, and hears it from the side", () => {
    const ids = (c: number) => buildEmScene(draw("em", FIB_SEM, { c }).state).shapes.map((shape) => shape.id);
    expect(ids(0)).toEqual(expect.arrayContaining(["fib", "fib-ions", "se-signal"]));
    expect(ids(1)).toEqual(expect.arrayContaining(["fib", "fib-ions", "esb-signal"]));
  });

  it("draws what little is known", () => {
    expect(buildEmScene({ mode: null, parts: [] }).labels).toEqual([]);
  });
});

describe("a CT scanner from its recording", () => {
  it("stands the tube where it was for that projection", () => {
    const scene = (t: number) => buildCtScene(draw("ct", PROJECTIONS, { t }).state);
    const tube = (one: IsoScene) => one.shapes.find((shape) => shape.id === "tube");
    expect(tube(scene(0))).not.toEqual(tube(scene(90)));
    expect(draw("ct", PROJECTIONS, { t: 0 }).state).toMatchObject({
      tubeVoltage: "120 kV",
      exposure: "100 mA·s",
      gantryAngle: "0°",
      doseIndex: "45.3 mGy",
      // The copper was out of the beam.
      filtration: "Al 0.5 mm",
      exposureTime: "500 ms",
      projections: null,
    });
  });

  it("says what a slice was calculated from", () => {
    const { state, parts } = draw("ct", CT_SLICES, { z: 3 });
    expect(state).toMatchObject({ convolutionKernel: "STANDARD", tubeCurrent: "186 mA", pitch: 0.9, sliceThickness: "1.25 mm" });
    const made = parts.find((part) => part.title === "Reconstruction")!;
    expect(made.rows).toContainEqual({ label: "x, y", value: "984 angle × 888 detector" });
    expect(made.rows).toContainEqual({ label: "kernel", value: "STANDARD" });
  });

  it("calls its parts what a scanner calls them", () => {
    const { parts } = draw("ct", CT_SLICES, { z: 3 });
    const kinds = new Map(parts.map((part) => [part.id, part.kind]));
    expect(["scanner", "tube", "table"].map((id) => kinds.get(`part-${id}`))).toEqual(["scanner", "tube", "table"]);
  });
});

describe("a CT scanner with two tubes", () => {
  const both: RecordedLike = {
    axisNames: ["c", "x"],
    shape: [2, 8],
    recordedWith: structuredClone(CT_SLICES.recordedWith),
    recording: recording(
      block("TOGETHER", [
        hold([of("XRAY_TUBE", "tube", { voltage: "80 kilovolt" })], {}, [read("detector", { into: { c: 0 } })]),
        hold([of("XRAY_TUBE", "tube b", { voltage: "150 kilovolt" })], {}, [read("detector", { into: { c: 1 } })]),
      ]),
    ),
  };
  const elements = both.recordedWith!.elements as InstrumentPart[];
  elements.push({ ...structuredClone(elements.find((one) => one.kind === "XRAY_TUBE")!), id: "tube b", label: "Tube B" });

  it("draws the one that made the picture, and the other beside it", () => {
    expect(draw("ct", both, { c: 0 }).state).toMatchObject({
      tubeVoltage: "80 kV",
      otherTubes: [{ name: "Tube B", voltage: "150 kV", used: true }],
    });
    const { state } = draw("ct", both, { c: 1 });
    expect(state).toMatchObject({ tubeName: "Tube B", tubeVoltage: "150 kV", otherTubes: [{ voltage: "80 kV" }] });
    const scene = buildCtScene(state);
    expect(texts(scene)).toEqual(expect.arrayContaining(["150 kV", "80 kV"]));
    expect(scene.shapes.map(({ id }) => id)).toEqual(expect.arrayContaining(["fan", "tube-2-fan", "tube-2"]));
  });
});

describe("nothing recorded", () => {
  it("is no drawing", () => {
    expect(drawingsAt({ ...CONFOCAL, recordedWith: null }, recordingAt(CONFOCAL, {})[0], {})).toEqual([]);
  });
});

describe("a patch-clamp rig from its recording", () => {
  it("hangs what was held and measured where it belongs", () => {
    const { state } = draw("rig", PATCHED, { sweep: 3 });
    expect(state).toMatchObject({ mode: "VOLTAGE_CLAMP", holdingPotential: "-70 mV", seriesResistance: "15 MΩ" });
    expect(texts(buildRigScene(state))).toEqual(
      expect.arrayContaining(["VC · -70 mV", "Rs 15 MΩ", "32 °C"]),
    );
  });

  it("lists every step of a sweep, in the order they were played", () => {
    const [{ parts, unused }] = recordingAt(PATCHED, { sweep: 2 });
    const steps = parts.filter((part) => part.id === "headstage").flatMap((part) => part.settings.map(answerText));
    expect(steps).toEqual(["-70 mV", "-20 mV", "-70 mV"]);
    expect(unused).toEqual([]);
  });

  it("draws no pipette for what is outside of the cells", () => {
    const probe = structuredClone(PATCHED);
    const [electrode] = probe.recordedWith!.elements;
    electrode.nominal = { electrodeType: ElectrodeType.Field };
    expect(drawingsAt(probe, recordingAt(probe, { sweep: 0 })[0], { sweep: 0 })).toEqual([]);
    probe.recordedWith = structuredClone(probe.recordedWith)!;
    probe.recordedWith.elements[0].nominal = { electrodeType: ElectrodeType.Probe, contacts: 384 };
    const { state } = draw("probe", probe, { sweep: 0 });
    expect(state.probes).toMatchObject([{ contacts: 384, read: true }]);
    expect(texts(buildProbeScene(state))).toContain("384 contacts");
  });

  it("draws the other cell that was patched, and keeps what was said of each apart", () => {
    const paired = structuredClone(PATCHED);
    const components = paired.recordedWith!.elements as InstrumentPart[];
    const connections = paired.recordedWith!.edges as InstrumentWay[];
    const [pipette] = components;
    components.push({ ...structuredClone(pipette), id: "second", label: "Second pipette" });
    components.push({ ...structuredClone(components.find((one) => one.id === "headstage")!), id: "its headstage" });
    connections.push({ ...structuredClone(connections[0]), source: "second", target: "its headstage" });
    // Of the cell that this is not a recording of.
    const claim = paired.recording!.stated!.find(({ kind }) => kind === "SERIES_RESISTANCE")!;
    claim.part = "second";
    const { state } = draw("rig", paired, { sweep: 3 });
    expect(state).toMatchObject({
      holdingPotential: "-70 mV",
      seriesResistance: null,
      others: [{ name: "Second pipette", mode: null, seriesResistance: "15 MΩ" }],
    });
    const scene = buildRigScene(state);
    expect(styleOf(scene, "headstage")).toBe("solid");
    expect(styleOf(scene, "headstage-2")).toBe("ghost");
    expect(texts(scene)).toContain("Second pipette");
  });
});

describe("an instrument that is several machines", () => {
  const { elements: scanner } = MPRAGE.recordedWith!;
  const { elements, edges } = CONFOCAL.recordedWith!;
  const recordedWith = {
    // A microscope calls the parts of a scanner by other names.
    elements: [...scanner, ...elements],
    edges: [...edges!, { kind: "RADIO" as const, source: "body", target: "dish" }],
  };
  const drawn = (dataset: RecordedLike, at: Record<string, number>) =>
    drawingsAt({ ...dataset, recordedWith }, recordingAt({ ...dataset, recordedWith }, at)[0], at);
  const kinds = (drawings: Drawing[]) => drawings.map(({ kind, idle }) => [kind, idle ?? false]);

  it("has a drawing of each, and the one that was not used is idle", () => {
    expect(kinds(drawn(CONFOCAL, { c: 0, z: 0 }))).toEqual([["light", false], ["mr", true]]);
    expect(kinds(drawn(MPRAGE, {}))).toEqual([["light", true], ["mr", false]]);
  });

  it("draws the one that was used as if it were alone", () => {
    const same = (one: Drawing) => (one.kind === "mr" ? one.state : one.kind === "light" ? one.path.elements.map(({ id }) => id) : null);
    for (const [dataset, at] of [[CONFOCAL, { c: 0, z: 0 }], [MPRAGE, {}]] as const) {
      const [alone] = drawingsAt(dataset, recordingAt(dataset, at)[0], at);
      const among = drawn(dataset, at).find(({ idle }) => !idle)!;
      expect(same(among)).toEqual(same(alone));
    }
  });

  it("uses both where light stimulates a patched cell", () => {
    const rig = PATCHED.recordedWith!;
    const lit: RecordedLike = {
      ...PATCHED,
      recordedWith: {
        elements: [...rig.elements, { id: "blue", kind: "LASER" }, { id: "slice", kind: "SAMPLE" }],
        edges: [...rig.edges!, { kind: "LIGHT", source: "blue", target: "slice", roles: ["STIMULATION"] }],
      },
      recording: recording(
        loop(["sweep"], [
          hold([of("LASER", "blue", { power: "1 milliwatt" })], { duration: "5 millisecond" }),
          read("headstage", { gives: ["t"], duration: "1 second" }),
        ], { how: "TOGETHER" }),
      ),
    };
    const drawings = drawingsAt(lit, recordingAt(lit, { sweep: 1 })[0], { sweep: 1 });
    expect(kinds(drawings)).toEqual([["light", false], ["rig", false]]);
  });
});
