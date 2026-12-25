import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { ElementKind } from "@/lib/mikro/api/graphql";
import { brightfield, confocal, edge, element, graph, widefield } from "../lightPath.fixtures";
import { layoutLightPath } from "../lightPathLayout";
import {
  buildLightPath,
  elementDetails,
  fromGraph,
  inspectLightPath,
  toNanometers,
  wavelengthToColor,
  type DrawnPath,
  type PartKind,
} from "../lightPathModel";
/* eslint-enable import/first */

const arms = (path: ReturnType<typeof buildLightPath>) =>
  Object.fromEntries(path.elements.map((entry) => [entry.id, entry.arm]));
const phases = (path: ReturnType<typeof buildLightPath>) =>
  Object.fromEntries(path.beams.map((beam) => [beam.id, beam.phase]));

describe("buildLightPath", () => {
  it("walks the objective twice and stops", () => {
    const path = buildLightPath(fromGraph(widefield));
    expect(path.epi).toBe(true);
    expect(arms(path)).toEqual({
      illuminator: "illumination",
      objective: "shared",
      sample: "sample",
      camera: "detection",
    });
    expect(phases(path)).toEqual({
      "illuminator:out->objective:illum-in": "illumination",
      "objective:illum-out->sample:illum-in": "illumination",
      "sample:em-out->objective:det-in": "detection",
      "objective:det-out->camera:in": "detection",
    });
  });

  it("colours the beam from the band on the port it leaves by", () => {
    const path = buildLightPath(fromGraph(widefield));
    const nm = Object.fromEntries(path.beams.map((beam) => [beam.id, beam.nm]));
    expect(nm["illuminator:out->objective:illum-in"]).toBe(488);
    // Carried through an element that states nothing of its own.
    expect(nm["objective:illum-out->sample:illum-in"]).toBe(488);
    // Excitation is not what comes back.
    expect(nm["sample:em-out->objective:det-in"]).toBe(525);
  });

  it("keeps every element and both arms of a splitter", () => {
    const path = buildLightPath(fromGraph(confocal));
    expect(path.elements).toHaveLength(confocal.elements.length);
    expect(path.beams).toHaveLength(confocal.edges.length);
    expect(arms(path)).toMatchObject({
      "488": "illumination",
      "561": "illumination",
      combiner: "illumination",
      dichroic: "shared",
      objective: "shared",
      pinhole: "detection",
      pmt1: "detection",
      pmt2: "detection",
      spare: "loose",
    });
    // Two lasers at the same distance stand side by side, not on top of each other.
    const lanes = path.elements.filter((entry) => entry.kind === ElementKind.Laser).map((entry) => entry.lane);
    expect(lanes.sort()).toEqual([0, 1]);
    const nm = Object.fromEntries(path.beams.map((beam) => [beam.id, beam.nm]));
    expect(nm["488->combiner"]).toBe(488);
    expect(nm["561->combiner"]).toBe(561);
    // The dichroic's band is what it sends on to the detectors.
    expect(nm["dichroic->pinhole"]).toBe(600);
    expect(nm["green->pmt1"]).toBe(525);
  });

  it("reads a source that never passes the objective as transmitted light", () => {
    const path = buildLightPath(fromGraph(brightfield));
    expect(path.epi).toBe(false);
    expect(arms(path)).toEqual({ lamp: "illumination", sample: "sample", objective: "shared", camera: "detection" });
  });

  it("takes beam colours and element settings from the state", () => {
    const state = {
      elements: [{ element: "pinhole", diameter: "50 µm", settings: [] }],
      beams: [{ edge: "488->combiner", wavelength: "491 nm" }],
    } as unknown as Parameters<typeof fromGraph>[1];
    const path = buildLightPath(fromGraph(confocal, state));
    expect(path.beams.find((beam) => beam.id === "488->combiner")!.nm).toBe(491);
    const pinhole = path.elements.find((entry) => entry.id === "pinhole")!;
    expect(pinhole.element.details).toContainEqual({ label: "Diameter", value: "50 µm" });
  });

  it("survives a graph with no edges and one naming a missing element", () => {
    const path = buildLightPath(
      fromGraph(graph([element("a", ElementKind.Laser), element("b", ElementKind.Detector)], [edge("a", "ghost")])),
    );
    expect(path.beams).toEqual([]);
    expect(path.elements.map((entry) => entry.arm)).toEqual(["loose", "loose"]);
  });
});

describe("layoutLightPath", () => {
  it.each([
    ["widefield", widefield],
    ["confocal", confocal],
    ["brightfield", brightfield],
  ])("gives every element of %s its own place", (_name, fixture) => {
    const layout = layoutLightPath(buildLightPath(fromGraph(fixture)));
    const places = layout.nodes.map((node) => node.position.join(","));
    expect(new Set(places).size).toBe(fixture.elements.length);
    for (const beam of layout.beams) expect(beam.points.length).toBeGreaterThanOrEqual(2);
  });

  it("stands an epi source beside the axis and a transmitted one above the stage", () => {
    const at = (fixture: typeof widefield, id: string) =>
      layoutLightPath(buildLightPath(fromGraph(fixture))).nodes.find((node) => node.id === id)!.position;
    const sample = at(widefield, "sample");
    expect(at(widefield, "illuminator")[0]).toBeLessThan(0);
    expect(at(widefield, "illuminator")[1]).toBeLessThan(sample[1]);
    expect(at(widefield, "camera")[0]).toBeGreaterThan(0);
    expect(at(brightfield, "lamp")[0]).toBe(0);
    expect(at(brightfield, "lamp")[1]).toBeGreaterThan(at(brightfield, "sample")[1]);
  });

  it("leaves a lamp above the stage while a laser comes in through the objective", () => {
    const both = graph(
      [
        element("lamp", ElementKind.Lamp),
        element("laser", ElementKind.Laser, { nominalWavelength: "405 nm" }),
        element("cube", ElementKind.BeamSplitter),
        element("objective", ElementKind.Objective),
        element("sample", ElementKind.Sample),
        element("camera", ElementKind.Ccd),
      ],
      [
        edge("lamp", "sample"),
        edge("laser", "cube"),
        edge("cube", "objective"),
        edge("objective", "sample"),
        edge("sample", "objective"),
        edge("objective", "cube:back"),
        edge("cube", "camera"),
      ],
    );
    const { nodes } = layoutLightPath(buildLightPath(fromGraph(both)));
    const at = (id: string) => nodes.find((node) => node.id === id)!.position;
    expect(at("lamp")[0]).toBe(0);
    expect(at("lamp")[1]).toBeGreaterThan(at("sample")[1]);
    expect(at("laser")[0]).toBeLessThan(0);
    expect(at("laser")[1]).toBeLessThan(at("sample")[1]);
  });

  it("turns a corner where no folding element was recorded, and draws a ghost there", () => {
    const layout = layoutLightPath(buildLightPath(fromGraph(widefield)));
    const into = layout.beams.find((beam) => beam.id === "illuminator:out->objective:illum-in")!;
    expect(into.points).toHaveLength(3);
    expect(layout.ghost.map((part) => part.id)).toContain("cube");
    // A recorded dichroic IS the fold: no ghost in its place.
    expect(layoutLightPath(buildLightPath(fromGraph(confocal))).ghost.map((part) => part.id)).not.toContain("cube");
  });

  it("uses recorded poses when asked to, and every element has one", () => {
    const posed = graph(
      [
        element("a", ElementKind.Laser, { pose: { position: { x: 0, y: 0, z: 0 } } }),
        element("b", ElementKind.Detector, { pose: { position: { x: 10, y: 0, z: 0 } } }),
      ],
      [edge("a", "b")],
    );
    const path = buildLightPath(fromGraph(posed));
    expect(layoutLightPath(path)).toMatchObject({ posed: false, canBePosed: true });
    expect(layoutLightPath(buildLightPath(fromGraph(widefield)), { byPose: true })).toMatchObject({
      posed: false,
      canBePosed: false,
    });
    const layout = layoutLightPath(path, { byPose: true });
    expect(layout.posed).toBe(true);
    expect(layout.ghost).toEqual([]);
    // 10 mm apart, drawn two arm steps apart: what an asset's mm are scaled by.
    expect(layout.mmScale).toBeCloseTo(0.25);
    expect(layout.nodes[0].position[0]).toBeLessThan(layout.nodes[1].position[0]);
  });
});

type Roles = "illumination" | "detection" | null;
/** A path as a recording gives it: its light says which way it goes. */
const drawn = (kinds: Record<string, PartKind>, edges: [string, string, Roles][]): DrawnPath => ({
  elements: Object.entries(kinds).map(([id, kind]) => ({
    id, kind, label: id, nm: kind === "LASER" ? 633 : null, band: null, details: [], rows: [],
  })),
  edges: edges.map(([from, to, phase]) => ({ id: `${from}->${to}`, from, to, phase, nm: null, note: null })),
});
const laid = (path: DrawnPath) => {
  const layout = layoutLightPath(buildLightPath(path));
  return {
    ...layout,
    at: Object.fromEntries(layout.nodes.map((node) => [node.id, node])),
    beam: Object.fromEntries(layout.beams.map((beam) => [beam.id, beam])),
  };
};

const interferometer = drawn(
  { laser: "LASER", split: "BEAM_SPLITTER", up: "MIRROR", over: "MIRROR", cell: "SAMPLE", objective: "OBJECTIVE", join: "BEAM_SPLITTER", camera: "CCD" },
  [
    ["laser", "split", null],
    ["split", "cell", null],
    ["cell", "objective", "detection"],
    ["objective", "join", "detection"],
    ["split", "up", null],
    ["up", "over", null],
    ["over", "join", null],
    ["join", "camera", null],
  ],
);

describe("a logical order, with no poses", () => {
  it("leads a reference around the sample, in the colour of its laser", () => {
    const path = buildLightPath(interferometer);
    expect(path.epi).toBe(false);
    expect(arms(path)).toMatchObject({ up: "side", over: "side", join: "detection", split: "illumination" });
    const { at, beam } = laid(interferometer);
    // A rectangle: over from the splitter, down, and back to where the two meet.
    expect(at.up.position[1]).toBeCloseTo(at.split.position[1]);
    expect(at.over.position[1]).toBeCloseTo(at.join.position[1]);
    expect(at.up.position[0]).toBe(at.over.position[0]);
    expect(at.up.position[0]).not.toBe(at.laser.position[0]);
    expect(beam["over->join"].nm).toBe(633);
    // The two corners turn the light opposite ways.
    expect(at.up.mirror).not.toEqual(at.over.mirror);
  });

  it("comes from the side when it only excites, from above when it is what is seen", () => {
    const parts = { laser: "LASER", lighting: "OBJECTIVE", fish: "SAMPLE", looking: "OBJECTIVE", camera: "CCD" } as const;
    const seen = (phase: Roles) =>
      laid(drawn(parts, [
        ["laser", "lighting", phase],
        ["lighting", "fish", phase],
        ["fish", "looking", "detection"],
        ["looking", "camera", "detection"],
      ])).at;
    const sheet = seen("illumination");
    expect(sheet.lighting.position[1]).toBe(sheet.fish.position[1]);
    expect(sheet.lighting).toMatchObject({ axis: "x", direction: 1 });
    expect(sheet.looking).toMatchObject({ axis: "y", direction: 1 });
    expect(seen(null).lighting.position[1]).toBeGreaterThan(sheet.fish.position[1]);
  });

  it("believes the poses on record over that guess", () => {
    const lit = (y: number, x: number) => {
      const path = drawn({ laser: "LASER", fish: "SAMPLE", looking: "OBJECTIVE" }, [
        ["laser", "fish", "illumination"],
        ["fish", "looking", "detection"],
      ]);
      const poses = [{ x, y, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: -50, z: 0 }];
      const { at, posed } = laid({
        ...path,
        elements: path.elements.map((element, index) => ({ ...element, pose: { position: poses[index] } })),
      });
      expect(posed).toBe(false);
      return at.laser.position[1] - at.fish.position[1];
    };
    expect(lit(0, -100)).toBe(0);
    expect(lit(100, 0)).toBeGreaterThan(0);
  });

  it("sends one of two lasers straight in and the other from the side", () => {
    const { at } = laid(drawn(
      { a: "LASER", b: "LASER", vortex: "PHASE_PLATE", combine: "BEAM_SPLITTER", dichroic: "BEAM_SPLITTER", objective: "OBJECTIVE", cell: "SAMPLE", apd: "DETECTOR" },
      [
        ["a", "combine", "illumination"],
        ["b", "vortex", "illumination"],
        ["vortex", "combine", "illumination"],
        ["combine", "dichroic", "illumination"],
        ["dichroic", "objective", "illumination"],
        ["objective", "cell", "illumination"],
        ["cell", "objective", "detection"],
        ["objective", "dichroic", "detection"],
        ["dichroic", "apd", "detection"],
      ],
    ));
    // The longer way is one straight line, and the short one meets it square.
    for (const id of ["b", "vortex", "combine"]) expect(at[id].position.slice(1)).toEqual([at.dichroic.position[1], 0]);
    expect(at.a).toMatchObject({ axis: "z", direction: -1 });
    expect(at.a.position[0]).toBe(at.combine.position[0]);
  });

  it("brings a laser in at the height of the part it joins", () => {
    const { at } = laid(drawn(
      { white: "LASER", sted: "LASER", aobs: "BEAM_SPLITTER", scanner: "SCANNER", objective: "OBJECTIVE", cell: "SAMPLE", apd: "DETECTOR" },
      [
        ["white", "aobs", "illumination"],
        ["aobs", "scanner", "illumination"],
        ["sted", "scanner", "illumination"],
        ["scanner", "objective", "illumination"],
        ["objective", "cell", "illumination"],
        ["cell", "objective", "detection"],
        ["objective", "scanner", "detection"],
        ["scanner", "aobs", "detection"],
        ["aobs", "apd", "detection"],
      ],
    ));
    expect(at.white.position[1]).toBe(at.aobs.position[1]);
    expect(at.sted.position[1]).toBe(at.scanner.position[1]);
    expect(at.sted.position[1]).toBeGreaterThan(at.white.position[1]);
  });

  it("draws light that is seen through no objective of its own straight through", () => {
    const { at } = laid(drawn(
      { pump: "LASER", stokes: "LASER", objective: "OBJECTIVE", cell: "SAMPLE", diode: "DETECTOR" },
      [
        ["pump", "objective", "illumination"],
        ["stokes", "objective", "illumination"],
        ["objective", "cell", "illumination"],
        ["cell", "diode", "detection"],
      ],
    ));
    expect(at.objective).toMatchObject({ axis: "y", direction: -1 });
    expect(at.objective.position[1]).toBeGreaterThan(at.cell.position[1]);
  });

  it("starts a beam where it leaves the laser and ends it at the front of the camera", () => {
    const { at, beam } = laid(interferometer);
    const start = beam["laser->split"].points[0];
    const end = beam["join->camera"].points.at(-1)!;
    // Down from above, by the length of the housing.
    expect(at.laser.position[1] - start[1]).toBeCloseTo(0.61);
    expect(at.camera.position[0] - end[0]).toBeCloseTo(0.51);
  });
});

describe("wavelengths", () => {
  it("reads lengths through the shared parser", () => {
    expect(toNanometers("488 nm")).toBe(488);
    expect(toNanometers("0.5 µm")).toBe(500);
    expect(toNanometers(null)).toBeNull();
    expect(toNanometers("soon")).toBeNull();
  });

  it("colours by what the eye sees", () => {
    const rgb = (nm: number) => wavelengthToColor(nm).match(/\d+/g)!.map(Number);
    const [blueR, , blueB] = rgb(470);
    expect(blueB).toBeGreaterThan(blueR);
    const [, greenG, greenB] = rgb(525);
    expect(greenG).toBeGreaterThan(greenB);
    const [redR, redG] = rgb(650);
    expect(redR).toBeGreaterThan(redG);
    // Out of range clamps instead of going black.
    expect(wavelengthToColor(1040)).toBe(wavelengthToColor(750));
  });

  it("lists only what an element states", () => {
    const [, objective] = widefield.elements;
    expect(elementDetails(objective)).toEqual([
      { label: "Magnification", value: "60×" },
      { label: "NA", value: "1.27" },
      { label: "det-out", value: "525 nm – 525 nm" },
    ]);
  });

  it("names a custom element by its kind, settings and prescription", () => {
    const [slm] = graph(
      [
        element("slm", ElementKind.Custom, {
          customKind: "SLM",
          description: null,
          settings: [{ name: "pattern", quantity: null, number: null, text: "checker", flag: null }],
          surfaces: [{ material: "N-BK7", reflects: null }, { material: null, reflects: true }],
        }),
      ],
      [],
    ).elements;
    expect(elementDetails(slm)).toEqual([
      { label: "Kind", value: "SLM" },
      { label: "pattern", value: "checker" },
      { label: "Prescription", value: "2 surfaces · N-BK7, mirror" },
    ]);
  });
});

describe("inspectLightPath", () => {
  it("has a section per element, keyed by the schematic's node id, then the beams", () => {
    const sections = inspectLightPath(fromGraph(confocal));
    const elementSections = sections.filter((section) => section.id !== "beams");
    expect(elementSections.map((section) => section.part)).toEqual(confocal.elements.map((element) => element.id));
    const beams = sections.find((section) => section.id === "beams")!;
    expect(beams.rows).toHaveLength(confocal.edges.length);
    expect(beams.rows.every((row) => row.label.includes("→"))).toBe(true);
    // Every field the fragment carries is listed, not only the curated ones.
    expect(elementSections.every((section) => section.rows.some((row) => row.label === "manufacturer"))).toBe(true);
  });
});
