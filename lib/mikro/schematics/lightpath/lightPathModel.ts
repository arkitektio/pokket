import { formatDisplay, toBase } from "../quantities";
import {
  type ElementKind,
  type PathElementKind,
  type EdgeBeamFragment,
  type ElementStateFragment,
  type LightpathGraphFragment,
} from "@/lib/mikro/api/graphql";
import { fieldRows, type InspectRow, type InspectSection } from "../inspection";

/**
 * A light path, read as a microscope: which elements light the sample, which
 * ones carry its light to a detector, and what colour each beam is.
 *
 * Pure. Every element and every edge of the path comes out the other side —
 * two lasers stay two, and both arms of a splitter survive. The picture
 * (`lightPathLayout.ts`) and both renderers are built on this reading.
 *
 * What is read is a `DrawnPath`: a dataset's facts give one for every position
 * (`recordedPath.ts`), and an instrument's graph is made into one (`fromGraph`).
 */

export type LightElement = LightpathGraphFragment["elements"][number];

/** How the instrument was set where the path was recorded: its element states and beams. */
export type PathState = {
  elements: readonly ElementStateFragment[];
  beams: readonly EdgeBeamFragment[];
};

export type Phase = "illumination" | "detection";

/** Every kind of piece light can meet, of a graph or of a recorded path. */
export type PartKind = `${ElementKind}` | `${PathElementKind}`;

type MaybeNumbers = { x?: number | null; y?: number | null; z?: number | null };
export type DrawnPose = {
  position?: MaybeNumbers | null;
  orientation?: { rx?: number | null; ry?: number | null; rz?: number | null } | null;
} | null;

export type ElementDetail = { label: string; value: string };

export type DrawnElement = {
  id: string;
  label: string | null;
  kind: PartKind;
  /** The wavelength a source gives, in nanometres. */
  nm: number | null;
  /** The middle of the band it passes on, in nanometres. */
  band: number | null;
  pose?: DrawnPose;
  /** Its uploaded model, by ref, and where that sits on it. */
  asset?: string | null;
  assetPose?: DrawnPose;
  /** What a hover card says: only what is on record. */
  details: ElementDetail[];
  /** Everything there is, for the inspector. */
  rows: InspectRow[];
  /** Of what only light of another moment met: when that was, "before". */
  when?: string | null;
};

export type DrawnEdge = {
  id: string;
  from: string;
  to: string;
  /** The wavelength on it, when that is on record rather than carried along. */
  nm: number | null;
  /** Which way light went on it. Null: not said, so worked out from what it connects. */
  phase: Phase | null;
  /** What else is on record about it. */
  note: string | null;
  /** Of light that was not on for this picture: when it was, "before". */
  when?: string | null;
};

export type DrawnPath = {
  elements: readonly DrawnElement[];
  edges: readonly DrawnEdge[];
  /** What it was made from, for "Copy JSON". */
  raw?: unknown;
};

/**
 * Where an element sits on the stand: on the way in, at the sample, on the
 * way out, on the axis both beams share (the objective and the cube of an epi
 * microscope), on a branch that goes around the sample (a reference mirror, a
 * power monitor), or connected to nothing.
 */
export type Arm = "illumination" | "shared" | "sample" | "detection" | "side" | "loose";

export type PathElement = {
  id: string;
  element: DrawnElement;
  kind: PartKind;
  arm: Arm;
  /** Steps from the sample along the arm; 0 is nearest. On a side branch: from where it left. */
  order: number;
  /** Which of several elements at the same `order` this one is. */
  lane: number;
  /** On a side branch: the element it left the path at. */
  leaves?: string;
};

export type PathBeam = {
  id: string;
  from: string;
  to: string;
  phase: Phase;
  /** Wavelength in nanometres, or null when the graph states none. */
  nm: number | null;
  /** It was not on for this picture. */
  faint: boolean;
};

export type LightPath = {
  elements: PathElement[];
  beams: PathBeam[];
  /** Excitation and emission share the objective. */
  epi: boolean;
  /**
   * It is lit from the side: by light that only excites, and is seen through an objective of its
   * own. Seen through none, it is the light that went straight on, as in stimulated Raman.
   */
  aside: boolean;
};

const SOURCE_KINDS: ReadonlySet<PartKind> = new Set<PartKind>(["LASER", "LAMP", "OTHER_SOURCE"]);
const SAMPLE_KINDS: ReadonlySet<PartKind> = new Set<PartKind>(["SAMPLE", "STAGE"]);

/** A length on the wire ("488 nm") as nanometres. */
export const toNanometers = (value: string | number | null | undefined): number | null => {
  // The shared parser's base length is the micrometre.
  const micrometers = toBase(value, "length");
  return Number.isFinite(micrometers) ? micrometers * 1000 : null;
};

type SpectrumLike = { min: string; max: string } | null | undefined;

const spectrumCenter = (spectrum: SpectrumLike): number | null => {
  if (!spectrum) return null;
  const min = toNanometers(spectrum.min);
  const max = toNanometers(spectrum.max);
  if (min === null || max === null) return null;
  return (min + max) / 2;
};

const portSpectrum = (element: LightElement | undefined, portId: string): SpectrumLike =>
  element?.ports.find((port) => port.id === portId)?.spectrum;

const bandOf = (element: LightElement | undefined): SpectrumLike =>
  element && "band" in element ? element.band : null;

const nominalOf = (element: LightElement | undefined): number | null =>
  element && "nominalWavelength" in element ? toNanometers(element.nominalWavelength) : null;

/**
 * The colour a wavelength is seen as, as an `rgb()` string. Outside the
 * visible range there is nothing to see: ultraviolet is drawn violet and
 * infrared deep red, the conventions of a filter chart. Null (no wavelength
 * recorded) is the caller's to draw as neutral.
 */
export const wavelengthToColor = (nm: number): string => {
  const w = Math.min(Math.max(nm, 380), 750);
  let r = 0;
  let g = 0;
  let b = 0;
  if (w < 440) [r, g, b] = [(440 - w) / 60, 0, 1];
  else if (w < 490) [r, g, b] = [0, (w - 440) / 50, 1];
  else if (w < 510) [r, g, b] = [0, 1, (510 - w) / 20];
  else if (w < 580) [r, g, b] = [(w - 510) / 70, 1, 0];
  else if (w < 645) [r, g, b] = [1, (645 - w) / 65, 0];
  else [r, g, b] = [1, 0, 0];
  // Keep the ends of the range bright enough to read on a dark panel.
  const floor = 0.25;
  const channel = (value: number) => Math.round(255 * (floor + (1 - floor) * value));
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
};

export const buildLightPath = (graph: DrawnPath): LightPath => {
  const byId = new Map<string, DrawnElement>();
  for (const element of graph.elements) byId.set(element.id, element);

  // An edge naming an element the graph does not carry cannot be drawn.
  const edges = graph.edges.filter(
    (edge) => byId.has(edge.from) && byId.has(edge.to),
  );
  const outgoing = new Map<string, DrawnEdge[]>();
  const incoming = new Map<string, DrawnEdge[]>();
  for (const edge of edges) {
    outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]);
    incoming.set(edge.to, [...(incoming.get(edge.to) ?? []), edge]);
  }

  // Where excitation turns into emission: the sample, or — in a graph that
  // records none — the objective standing in front of it.
  const pivots = new Set(
    (graph.elements.some((element) => SAMPLE_KINDS.has(element.kind))
      ? graph.elements.filter((element) => SAMPLE_KINDS.has(element.kind))
      : graph.elements.filter((element) => element.kind === "OBJECTIVE")
    ).map((element) => element.id),
  );

  // Hops to the nearest pivot, walking the edges backwards. An element with a
  // distance is on the way in; one without can only be on the way out.
  const toPivot = new Map<string, number>();
  let frontier = [...pivots];
  for (const id of frontier) toPivot.set(id, 0);
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const edge of incoming.get(id) ?? []) {
        if (toPivot.has(edge.from)) continue;
        toPivot.set(edge.from, toPivot.get(id)! + 1);
        next.push(edge.from);
      }
    }
    frontier = next;
  }

  const beams = new Map<string, PathBeam>();
  const depth: Record<Phase, Map<string, number>> = {
    illumination: new Map(),
    detection: new Map(),
  };
  /** The wavelength the light had on the way in, where it met an element. */
  const arrived = new Map<string, number | null>();

  /**
   * Follow the light forward from `starts`. An element is visited once per
   * phase, so the objective of an epi microscope — which the graph passes
   * twice — is walked twice and the walk still ends. `met` is what was visited.
   */
  const walk = (
    phase: Phase,
    starts: { id: string; nm: number | null }[],
    follows: (edge: DrawnEdge) => boolean,
    met: Map<string, number> = depth[phase],
  ) => {
    const visit = (id: string, steps: number) => {
      for (const one of [met, depth[phase]]) if (!one.has(id)) one.set(id, steps);
    };
    let queue = starts;
    for (const { id } of queue) visit(id, 0);
    while (queue.length > 0) {
      const next: typeof queue = [];
      for (const { id, nm } of queue) {
        for (const edge of outgoing.get(id) ?? []) {
          const drawn = beams.get(edge.id);
          if ((drawn && drawn.phase !== phase) || (edge.phase ?? phase) !== phase || !follows(edge)) continue;
          const source = byId.get(id);
          const carried =
            edge.nm ??
            nm ??
            // What a dichroic or a splitter passes on is its band. On the way
            // in only a filter's says what the light is: a lamp's has none.
            (phase === "detection" || source?.kind === "FILTER" ? (source?.band ?? null) : null);
          if (!drawn) {
            const faint = Boolean(edge.when);
            beams.set(edge.id, { id: edge.id, from: edge.from, to: edge.to, phase, nm: carried, faint });
          }
          const target = edge.to;
          if (phase === "illumination" && !arrived.has(target)) arrived.set(target, carried);
          if (met.has(target)) continue;
          visit(target, met.get(id)! + 1);
          // Excitation ends at the sample; what leaves it is another colour.
          if (phase === "illumination" && pivots.has(target)) continue;
          next.push({ id: target, nm: carried });
        }
      }
      queue = next;
    }
  };

  const sources = graph.elements.filter(
    (element) => SOURCE_KINDS.has(element.kind) && !pivots.has(element.id),
  );
  const starts = (
    sources.length > 0
      ? sources
      : graph.elements.filter(
          (element) =>
            !pivots.has(element.id) &&
            (incoming.get(element.id) ?? []).length === 0 &&
            (outgoing.get(element.id) ?? []).length > 0,
        )
  ).map((element) => ({ id: element.id, nm: element.nm, faint: Boolean(element.when) }));

  // In: only along edges that get closer to the sample. The objective's other
  // way out (back to the cube, on to the camera) belongs to the way back.
  const nears = (edge: DrawnEdge) => {
    const here = toPivot.get(edge.from);
    const there = toPivot.get(edge.to);
    return here !== undefined && there !== undefined && there < here;
  };
  walk("illumination", starts.filter(({ faint }) => !faint), (edge) => !edge.when && nears(edge));
  // Light of another moment comes second: a way both took has the colour of
  // what was on, and it is followed along it to where the two part.
  walk("illumination", starts.filter(({ faint }) => faint), nears, new Map());
  const reaches = new Set(depth.illumination.keys());
  // Out: everything downstream of the sample, never back into it.
  walk(
    "detection",
    [...pivots].map((id) => ({ id, nm: null })),
    (edge) => !pivots.has(edge.to),
  );
  // What is left hangs off the way in without reaching the sample (a power
  // monitor behind a pick-off, the reference of an interferometer): still the
  // light of the illumination, in its colour.
  walk(
    "illumination",
    [...depth.illumination.keys()]
      .filter((id) => !depth.detection.has(id))
      .map((id) => ({ id, nm: arrived.get(id) ?? byId.get(id)?.nm ?? null })),
    () => true,
  );
  for (const edge of edges) {
    if (beams.has(edge.id)) continue;
    beams.set(edge.id, {
      id: edge.id,
      from: edge.from,
      to: edge.to,
      phase: edge.phase ?? "illumination",
      nm: edge.nm,
      faint: Boolean(edge.when),
    });
  }

  // Where each branch around the sample left the path, and how far along it an element is.
  const branch = new Map<string, { leaves: string; order: number }>();
  const goesAround = (id: string) =>
    reaches.size > 0 && !reaches.has(id) && !toPivot.has(id) && !depth.detection.has(id);
  let leaving = [...reaches, ...depth.detection.keys()].map((id) => ({ id, leaves: id, order: 0 }));
  while (leaving.length > 0) {
    const next: typeof leaving = [];
    for (const { id, leaves, order } of leaving) {
      for (const { to } of outgoing.get(id) ?? []) {
        if (branch.has(to) || !goesAround(to)) continue;
        branch.set(to, { leaves, order: order + 1 });
        next.push({ id: to, leaves, order: order + 1 });
      }
    }
    leaving = next;
  }

  const connected = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const placed = graph.elements.map((element): Omit<PathElement, "lane"> => {
    const base = { id: element.id, element, kind: element.kind };
    if (SAMPLE_KINDS.has(element.kind)) return { ...base, arm: "sample", order: 0 };
    if (!connected.has(element.id)) return { ...base, arm: "loose", order: 0 };
    const out = depth.detection.get(element.id);
    const lit = reaches.has(element.id) && !pivots.has(element.id);
    // Both beams pass it, or it is the objective the sample is seen through.
    if (out !== undefined && (lit || element.kind === "OBJECTIVE" || pivots.has(element.id))) {
      return { ...base, arm: "shared", order: out };
    }
    if (out !== undefined) return { ...base, arm: "detection", order: out };
    const side = branch.get(element.id);
    if (side) return { ...base, arm: "side", ...side };
    return {
      ...base,
      arm: "illumination",
      // Light of its own that never reaches the sample trails the arm.
      order: toPivot.get(element.id) ?? (depth.illumination.get(element.id) ?? 0) + 1,
    };
  });

  const lanes = new Map<string, number>();
  const elements = placed.map((entry) => {
    const key = `${entry.arm}:${entry.leaves ?? ""}:${entry.order}`;
    const lane = lanes.get(key) ?? 0;
    lanes.set(key, lane + 1);
    return { ...entry, lane };
  });

  const epi = elements.some(
    (entry) => entry.arm === "shared" && reaches.has(entry.id) && !pivots.has(entry.id),
  );

  // What came to the sample by itself, and of that what was on, if any was.
  const through = new Set(elements.filter(({ arm }) => arm === "shared").map(({ id }) => id));
  const direct = edges.filter((edge) => pivots.has(edge.to) && reaches.has(edge.from) && !through.has(edge.from));
  const shone = direct.some((edge) => !edge.when) ? direct.filter((edge) => !edge.when) : direct;
  const looksThrough = elements.some(({ arm, kind }) => arm === "shared" && kind === "OBJECTIVE");
  const aside = looksThrough && shone.some((edge) => edge.phase === "illumination");
  return { elements, beams: [...beams.values()], epi, aside };
};

/** How an element kind reads to a person. */
export const KIND_LABEL: Record<PartKind, string> = {
  APERTURE: "Aperture",
  BEAM_SPLITTER: "Beam splitter",
  CCD: "Camera",
  CHANGER: "Changer",
  CUSTOM: "Custom",
  DETECTOR: "Detector",
  DISPERSER: "Disperser",
  FILTER: "Filter",
  LAMP: "Lamp",
  LASER: "Laser",
  LENS: "Lens",
  MIRROR: "Mirror",
  MODULATOR: "Modulator",
  OBJECTIVE: "Objective",
  OTHER: "Element",
  OTHER_SOURCE: "Source",
  PHASE_PLATE: "Phase plate",
  PINHOLE: "Pinhole",
  POLARIZER: "Polarizer",
  SAMPLE: "Sample",
  SCANNER: "Scanner",
  SHUTTER: "Shutter",
  STAGE: "Stage",
  WAVEPLATE: "Waveplate",
};

const flag = (value: boolean | null | undefined, yes: string, no: string) =>
  value == null ? null : value ? yes : no;

/** What the state says about one element, as rows: only the slots it filled. */
export const stateDetails = (state?: ElementStateFragment): ElementDetail[] => {
  if (!state) return [];
  const rows: [string, string | number | null | undefined][] = [
    ["Engaged", flag(state.engaged, "yes", "no")],
    ["On", flag(state.on, "on", "off")],
    ["Power", state.power && formatDisplay(state.power)],
    ["Wavelength", state.wavelength && formatDisplay(state.wavelength, "length")],
    ["Repetition", state.repetitionRate && formatDisplay(state.repetitionRate)],
    ["Intensity", state.intensity],
    ["Shutter", flag(state.open, "open", "closed")],
    ["Transmission", state.transmission],
    ["Exposure", state.exposure && formatDisplay(state.exposure)],
    ["Gain", state.gain],
    ["Offset", state.offset],
    ["Voltage", state.voltage && formatDisplay(state.voltage)],
    ["Binning", state.binning],
    ["Collar", state.correctionCollar && formatDisplay(state.correctionCollar, "length")],
    ["Iris", state.iris && formatDisplay(state.iris, "length")],
    ["Focal length", state.focalLength && formatDisplay(state.focalLength, "length")],
    ["Transmittance", state.transmittance],
    ["Tilt", [state.tiltX, state.tiltY].some((t) => t != null) ? [state.tiltX, state.tiltY].map((t) => (t == null ? "–" : formatDisplay(t))).join(" / ") : null],
    ["R fraction", state.rFraction],
    ["Diameter", state.diameter && formatDisplay(state.diameter, "length")],
    ["Angle", state.angle && formatDisplay(state.angle)],
    ["Retardance", state.retardance],
  ];
  const out: ElementDetail[] = [];
  for (const [label, value] of rows) {
    if (value !== null && value !== undefined && value !== "") out.push({ label, value: String(value) });
  }
  for (const setting of state.settings) {
    const value = setting.quantity != null ? formatDisplay(setting.quantity) : (setting.number ?? setting.text ?? flag(setting.flag, "on", "off"));
    if (value != null) out.push({ label: setting.name, value: String(value) });
  }
  return out;
};

type SurfaceLike = { material?: string | null; reflects?: boolean | null };

/** A prescription in one line: how many surfaces, and what lies between them. */
const prescription = (surfaces: readonly SurfaceLike[]): string | null => {
  if (!surfaces.length) return null;
  const media = surfaces.map((s) => (s.reflects ? "mirror" : s.material)).filter(Boolean);
  const count = `${surfaces.length} surface${surfaces.length === 1 ? "" : "s"}`;
  return media.length ? `${count} · ${media.join(", ")}` : count;
};

const band = (spectrum: SpectrumLike): string | null =>
  spectrum ? `${formatDisplay(spectrum.min, "length")} – ${formatDisplay(spectrum.max, "length")}` : null;

/** What is recorded about one element, as rows: only what the graph states. */
export const elementDetails = (element: LightElement, state?: ElementStateFragment): ElementDetail[] => {
  const details: ElementDetail[] = [];
  const add = (label: string, value: string | number | null | undefined) => {
    if (value !== null && value !== undefined && value !== "") details.push({ label, value: String(value) });
  };

  switch (element.__typename) {
    case "LaserElement":
      add("Wavelength", element.nominalWavelength && formatDisplay(element.nominalWavelength, "length"));
      add("Pulse", element.pulseKind);
      add("Repetition", element.repetitionRate && formatDisplay(element.repetitionRate));
      break;
    case "LampElement":
      add("Type", element.lampType);
      break;
    case "ObjectiveElement":
      add("Magnification", element.magnification != null ? `${element.magnification}×` : null);
      add("NA", element.numericalAperture);
      add("Working distance", element.workingDistance && formatDisplay(element.workingDistance, "length"));
      add("Immersion", element.immersionMedium);
      break;
    case "DetectorElement":
      add("NEP", element.nepdWPerSqrtHz != null ? `${element.nepdWPerSqrtHz} W/√Hz` : null);
      break;
    case "CCDElement":
      add("Pixel size", element.pixelSize && formatDisplay(element.pixelSize, "length"));
      add("Resolution", element.resolution?.join(" × "));
      break;
    case "MirrorElement":
      add("Angle", element.angleDeg != null ? `${element.angleDeg}°` : null);
      add("Band", band(element.band));
      break;
    case "BeamSplitterElement":
      add("R / T", `${element.rFraction} / ${element.tFraction}`);
      add("Band", band(element.band));
      break;
    case "LensElement":
      add("Focal length", element.focalLength && formatDisplay(element.focalLength, "length"));
      break;
    case "PolarizerElement":
      add("Extinction", element.extinctionRatio);
      break;
    case "WaveplateElement":
      add("Retardance", element.retardance);
      break;
    case "ShutterElement":
      add("Type", element.shutterType);
      break;
    case "FilterElement":
      add("Type", element.filterKind);
      add("Transmittance", element.transmittance);
      add("Description", element.description);
      break;
    case "SampleElement":
    case "OtherElement":
      add("Description", element.description);
      break;
    case "CustomElement":
      add("Kind", element.customKind);
      add("Description", element.description);
      for (const setting of element.settings) {
        const flag = setting.flag == null ? null : setting.flag ? "on" : "off";
        add(setting.name, setting.quantity != null ? formatDisplay(setting.quantity) : (setting.number ?? setting.text ?? flag));
      }
      break;
    default:
      break;
  }

  if ("surfaces" in element) add("Prescription", prescription(element.surfaces));
  for (const row of stateDetails(state)) add(row.label, row.value);

  // A band stated on a port is the element's as far as a reader is concerned
  // (a converter that knows only "this channel is 525 nm" puts it there).
  for (const port of element.ports) {
    const stated = band(port.spectrum);
    if (stated) add(port.name, stated);
  }
  add("Manufacturer", element.manufacturer);
  add("Model", element.model);
  return details;
};

/** An instrument's graph, and how it was set where a path was recorded, ready to be drawn. */
export const fromGraph = (graph: LightpathGraphFragment, state?: PathState): DrawnPath => {
  const byId = new Map(graph.elements.map((element) => [element.id, element]));
  const settings = new Map((state?.elements ?? []).map((entry) => [entry.element, entry]));
  const stated = new Map((state?.beams ?? []).map((beam) => [beam.edge, beam.wavelength]));
  return {
    elements: graph.elements.map((element) => ({
      id: element.id,
      label: element.label,
      kind: element.kind,
      nm: nominalOf(element),
      band: spectrumCenter(bandOf(element)),
      pose: element.pose,
      asset: element.asset,
      assetPose: element.assetPose,
      details: elementDetails(element, settings.get(element.id)),
      rows: [
        ...fieldRows(element, ["id", "label", "kind", "ports"]),
        ...element.ports.map((port) => ({
          label: `port ${port.name}`,
          value: [port.role.toLowerCase(), port.channel != null ? `ch ${port.channel}` : null, band(port.spectrum)]
            .filter(Boolean)
            .join(" · "),
        })),
        ...stateDetails(settings.get(element.id)),
      ],
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      from: edge.sourceElementId,
      to: edge.targetElementId,
      nm:
        toNanometers(stated.get(edge.id)) ??
        spectrumCenter(portSpectrum(byId.get(edge.sourceElementId), edge.sourcePortId)),
      phase: null,
      note:
        [
          stated.get(edge.id) != null ? formatDisplay(stated.get(edge.id)!, "length") : null,
          edge.medium,
          edge.pathLength != null ? formatDisplay(edge.pathLength, "length") : null,
        ]
          .filter(Boolean)
          .join(" · ") || null,
    })),
    raw: graph,
  };
};

/**
 * Every element of the path with everything on record about it, then the beams
 * between them (`SchematicInspector`). Section parts are element ids, which
 * are the schematic's node ids, so hovering a section lights its element.
 */
export const inspectLightPath = (path: DrawnPath): InspectSection[] => {
  const names = new Map(path.elements.map((element) => [element.id, element.label || KIND_LABEL[element.kind]]));
  const elements: InspectSection[] = path.elements.map((element) => ({
    id: element.id,
    part: element.id,
    title: element.label || KIND_LABEL[element.kind],
    kind: KIND_LABEL[element.kind],
    rows: element.rows,
  }));
  const beams: InspectSection = {
    id: "beams",
    title: "Beams",
    kind: `${path.edges.length}`,
    rows: path.edges.map((edge) => ({
      label: `${names.get(edge.from) ?? edge.from} → ${names.get(edge.to) ?? edge.to}`,
      value: edge.note,
    })),
  };
  return path.edges.length ? [...elements, beams] : elements;
};
