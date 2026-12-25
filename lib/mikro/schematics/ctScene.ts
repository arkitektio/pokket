import { ENERGY, type IsoScene, type SchematicDetail, type SchematicHotspot, type SchematicLabel, type SchematicShape } from "./scene";
import { add, boxFaces, project, scale, tubeFaces, type Point, type Vec3 } from "./iso";
import { angleText, degrees, plain, shown } from "./quantity";
import type { InspectSection } from "./inspection";

/**
 * A CT scanner as the acquisition it describes: the gantry and the table in
 * faint outline, the tube and the detector arc facing each other across the
 * bore, the fan of X-rays between them — and the path the focal spot took
 * around the patient: a helix at the recorded pitch for a spiral scan, one
 * ring per position for a sequenced one. A recorded gantry tilt tilts the
 * ring. A scanner with a second tube has it a quarter turn on: nobody records
 * where, and that is about where they are built.
 */
export type CtTubeLike = {
  name: string;
  voltage?: string | null;
  current?: string | null;
  focalSpot?: string | null;
  /** It shone while this was recorded. */
  used: boolean;
};

export type CtStateLike = {
  tubeVoltage?: string | null;
  tubeCurrent?: string | null;
  exposureTime?: string | null;
  exposure?: string | null;
  acquisition?: string | null;
  pitch?: number | null;
  gantryTilt?: string | null;
  /** Where the tube stood on its way round; none: a whole turn, or not said. */
  gantryAngle?: string | null;
  /** What filtered the beam, e.g. "Al 2.5 mm". */
  filtration?: string | null;
  sliceThickness?: string | null;
  convolutionKernel?: string | null;
  focalSpot?: string | null;
  sourceToDetector?: string | null;
  sourceToIsocenter?: string | null;
  projections?: number | null;
  doseIndex?: string | null;
  contrastAgent?: string | null;
  /** The name of the tube, where there are more. */
  tubeName?: string | null;
  /** The tubes that did not make this picture. */
  otherTubes?: readonly CtTubeLike[];
};

export const CT_ACQUISITION: Record<string, string> = {
  SPIRAL: "spiral",
  SEQUENCED: "sequenced",
  CONSTANT_ANGLE: "constant angle",
  STATIONARY: "stationary",
  FREE: "free",
};

const OUTER = 2.3;
const BORE = 1.35;
const DEPTH = 0.42;
/** Where the tube and the detector sit, between the bore and the housing. */
const ORBIT = 1.82;
const TABLE_Y = -0.95;
/** The helix the focal spot draws, seen from the patient: inside the bore. */
const HELIX_RADIUS = 0.8;
/** The helix winds around the patient on the table, not around the bore. */
const HELIX_Y = TABLE_Y + 0.85;
const HELIX_FROM = -1.9;
const HELIX_TO = 2.3;
/** Pitch 1 draws turns this far apart (scene units); the pitch scales it. */
const TURN_AT_PITCH_ONE = 0.85;
/** Fewer turns than this read as a coil, more as a hatch. */
const MAX_TURNS = 8;

const details = (rows: [string, string | null][]): SchematicDetail[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

/** The focal spot's path around the patient, by acquisition kind. */
export const trajectoryOf = (acquisition: string | null | undefined, pitch: number | null | undefined): Vec3[][] => {
  if (acquisition === "SPIRAL") {
    const step = TURN_AT_PITCH_ONE * (pitch && pitch > 0 ? pitch : 1);
    const turns = Math.min(MAX_TURNS, (HELIX_TO - HELIX_FROM) / step);
    const samples = Math.ceil(turns * 32);
    return [
      Array.from({ length: samples + 1 }, (_, index) => {
        const phi = (index / samples) * turns * Math.PI * 2;
        return [
          Math.cos(phi) * HELIX_RADIUS,
          HELIX_Y + Math.sin(phi) * HELIX_RADIUS,
          HELIX_FROM + (index / samples) * turns * step,
        ] as Vec3;
      }),
    ];
  }
  if (acquisition === "SEQUENCED") {
    return [-1.5, -0.5, 0.5, 1.5].map((z) =>
      Array.from({ length: 33 }, (_, index) => {
        const phi = (index / 32) * Math.PI * 2;
        return [Math.cos(phi) * HELIX_RADIUS, HELIX_Y + Math.sin(phi) * HELIX_RADIUS, z] as Vec3;
      }),
    );
  }
  return [];
};

export const buildCtScene = (state: CtStateLike): IsoScene => {
  const kv = shown(state.tubeVoltage);
  const ma = shown(state.tubeCurrent);
  const sid = shown(state.sourceToDetector);
  const sod = shown(state.sourceToIsocenter);
  const tiltText = angleText(state.gantryTilt);
  const tilt = ((degrees(state.gantryTilt) ?? 0) * Math.PI) / 180;
  const angleTextOf = angleText(state.gantryAngle);
  /** The tube stands at the top of the ring unless it says otherwise. */
  const tubeAngle = Math.PI / 2 - ((degrees(state.gantryAngle) ?? 0) * Math.PI) / 180;
  const acquisition = state.acquisition ? (CT_ACQUISITION[state.acquisition] ?? state.acquisition.toLowerCase()) : null;
  const tubeRecorded = Boolean(kv || ma || state.exposureTime || state.exposure || state.focalSpot || state.filtration);

  // The ring's normal, tilted about x; "up" and "right" in its plane.
  const axis: Vec3 = [0, Math.sin(tilt), Math.cos(tilt)];
  const up: Vec3 = [0, Math.cos(tilt), -Math.sin(tilt)];
  const right: Vec3 = [1, 0, 0];
  const inRing = (radius: number, angle: number): Vec3 =>
    add(scale(right, Math.cos(angle) * radius), scale(up, Math.sin(angle) * radius));

  const shapes: SchematicShape[] = [];
  const labels: SchematicLabel[] = [];
  const hotspots: SchematicHotspot[] = [];

  // --- The table, behind the gantry first (its far end), then the gantry.
  shapes.push({ type: "solid", id: "table-far", faces: boxFaces([0, TABLE_Y, -1.6], [1.0, 0.12, 2.0]), style: "ghost" });
  const gantry = tubeFaces(scale(axis, -DEPTH), scale(axis, DEPTH), OUTER, OUTER, BORE);
  shapes.push({ type: "solid", id: "gantry-side", part: "gantry", faces: [gantry.side], style: "ghost" });
  shapes.push({ type: "solid", id: "bore", part: "gantry", faces: [{ shade: "flat", points: gantry.farCap }], style: "hole" });

  // --- The fan of X-rays from the focal spot onto the detector arc.
  const focal = inRing(ORBIT - 0.25, tubeAngle);
  const across = tubeAngle - Math.PI;
  const arcAcross = (angle: number) =>
    Array.from({ length: 17 }, (_, index) => inRing(ORBIT, angle - Math.PI - 0.55 + (1.1 * index) / 16));
  const detectorArc = arcAcross(tubeAngle);
  const fan = (id: string, part: string, angle: number, faint: boolean) =>
    shapes.push({
      type: "line",
      id,
      part,
      points: [inRing(ORBIT - 0.25, angle), ...arcAcross(angle)].map(project),
      closed: true,
      color: ENERGY,
      width: 0.8,
      opacity: faint ? 0.4 : 0.7,
      dashed: faint,
      fill: ENERGY,
      fillOpacity: faint ? 0.05 : 0.16,
    });
  const others = (state.otherTubes ?? []).map((tube, index, all) => ({
    ...tube,
    part: `tube-${index + 2}`,
    angle: tubeAngle - ((index + 1) * Math.PI) / (all.length + 1),
  }));
  for (const { part, angle, used } of others) if (used) fan(`${part}-fan`, part, angle, true);
  if (tubeRecorded || sid || sod) {
    fan("fan", "beam", tubeAngle, false);
    shapes.push({
      type: "line",
      id: "central-ray",
      part: "beam",
      points: [focal, inRing(ORBIT, across)].map(project),
      color: ENERGY,
      width: 0.8,
      dashed: true,
    });
  }

  // --- The gantry's face, the opening cut out.
  shapes.push({ type: "solid", id: "gantry-face", part: "gantry", faces: [gantry.cap], style: "ghost" });

  // --- Tube and detector, in front of the face (they are what was recorded).
  const tubeCenter = inRing(ORBIT + 0.05, tubeAngle);
  const housing = (id: string, angle: number, used: boolean) =>
    shapes.push({
      type: "solid",
      id,
      part: id,
      faces: boxFaces(
        add(inRing(ORBIT + 0.05, angle), scale(axis, DEPTH * 0.6)),
        // It lies along the ring: upright where the ring is.
        Math.abs(Math.sin(angle)) >= Math.SQRT1_2 ? [0.75, 0.34, 0.42] : [0.34, 0.75, 0.42],
      ),
      style: used ? "solid" : "ghost",
    });
  for (const { part, angle, used } of others) {
    housing(part, angle, used);
    shapes.push({
      type: "line",
      id: `${part}-detector`,
      part,
      points: arcAcross(angle).map((point) => project(add(point, scale(axis, DEPTH * 0.6)))),
      width: 3.2,
      opacity: 0.35,
    });
  }
  housing("tube", tubeAngle, tubeRecorded);
  shapes.push({
    type: "line",
    id: "detector",
    part: "detector",
    points: detectorArc.map((point) => project(add(point, scale(axis, DEPTH * 0.6)))),
    width: 3.2,
    opacity: sid || state.projections ? 0.9 : 0.35,
  });

  // --- The near end of the table, through the bore towards the viewer.
  shapes.push({ type: "solid", id: "table-near", faces: boxFaces([0, TABLE_Y, 1.9], [1.0, 0.12, 2.6]), style: "ghost" });

  // --- Where the focal spot went.
  const paths = trajectoryOf(state.acquisition, state.pitch);
  paths.forEach((path, index) =>
    shapes.push({
      type: "line",
      id: `trajectory-${index}`,
      part: "trajectory",
      points: path.map(project),
      color: ENERGY,
      width: 0.8,
      opacity: 0.55,
    }),
  );

  // --- Labels.
  const tubeTop = project(add(tubeCenter, [0, 0.35, 0]));
  if (kv || ma) {
    labels.push({ id: "tube", part: "tube", at: tubeTop, place: "above", text: [kv, ma].filter(Boolean).join(" · ") });
  }
  for (const { part, angle, used, voltage, current } of others) {
    const text = [shown(voltage), shown(current)].filter(Boolean).join(" · ");
    if (!used || !text) continue;
    const right = Math.cos(angle) >= 0;
    const at = add(inRing(ORBIT + 0.05, angle), add([right ? 0.2 : -0.2, 0, 0], scale(axis, DEPTH * 0.6)));
    labels.push({ id: part, part, at: project(at), place: right ? "right" : "left", text });
  }
  if (sid) {
    // Off the detector's far end, clear of the trajectory label under the table.
    const detectorEnd = project(add(inRing(ORBIT, across + 0.6), scale(axis, DEPTH * 0.6)));
    labels.push({ id: "sid", part: "detector", at: detectorEnd, place: Math.cos(across + 0.6) < 0 ? "left" : "right", text: `SID ${sid}` });
  }
  if (paths.length > 0) {
    const pitch = plain(state.pitch);
    labels.push({
      id: "trajectory",
      part: "trajectory",
      // Under the near end of the table, clear of the coil.
      at: project([0, TABLE_Y - 0.1, HELIX_TO + 0.4]),
      place: "below",
      energy: true,
      text: [acquisition, state.acquisition === "SPIRAL" && pitch ? `pitch ${pitch}` : null].filter(Boolean).join(" · "),
    });
  } else if (acquisition) {
    labels.push({ id: "acquisition", part: "gantry", at: project(inRing(OUTER, Math.PI * 0.8)), place: "left", text: acquisition });
  }
  if (tiltText && tilt !== 0) {
    labels.push({ id: "tilt", part: "gantry", at: project(inRing(OUTER, Math.PI * 0.25)), place: "right", text: `tilt ${tiltText}` });
  }

  // --- Hover cards.
  hotspots.push({
    part: "tube",
    at: project(tubeCenter),
    hover: {
      title: state.tubeName ?? "X-ray tube",
      details: details([
        ["voltage", kv],
        ["current", ma],
        ["exposure time", shown(state.exposureTime)],
        ["exposure", shown(state.exposure)],
        ["focal spot", shown(state.focalSpot)],
        ["filter", state.filtration ?? null],
      ]),
    },
  });
  for (const { part, angle, name, used, voltage, current, focalSpot } of others) {
    hotspots.push({
      part,
      at: project(inRing(ORBIT + 0.05, angle)),
      hover: {
        title: name,
        kind: used ? "shone alongside" : "did not shine",
        details: details([
          ["voltage", shown(voltage)],
          ["current", shown(current)],
          ["focal spot", shown(focalSpot)],
        ]),
      },
    });
  }
  hotspots.push({
    part: "detector",
    at: project(inRing(ORBIT, across)),
    hover: {
      title: "Detector",
      details: details([
        ["source → detector", sid],
        ["source → isocenter", sod],
        ["projections", state.projections != null ? String(state.projections) : null],
      ]),
    },
  });
  hotspots.push({
    part: "gantry",
    at: project(inRing(OUTER - 0.25, Math.PI * 0.85)),
    hover: {
      title: "Gantry",
      kind: acquisition ?? undefined,
      details: details([
        ["acquisition", acquisition],
        ["pitch", plain(state.pitch)],
        ["tilt", tiltText],
        ["angle", angleTextOf],
      ]),
    },
  });

  const aria = ["CT scanner", acquisition, kv, ma, state.acquisition === "SPIRAL" && plain(state.pitch) ? `pitch ${plain(state.pitch)}` : null]
    .filter(Boolean)
    .join(", ");

  return { shapes, labels, hotspots, aria };
};

export type { Point };

/** Every field of the record, by the part it belongs to (`SchematicInspector`). */
export const inspectCt = (state: CtStateLike): InspectSection[] => [
  {
    id: "tube",
    part: "tube",
    title: state.tubeName ?? "X-ray tube",
    rows: [
      { label: "tube voltage", value: shown(state.tubeVoltage) },
      { label: "tube current", value: shown(state.tubeCurrent) },
      { label: "exposure time", value: shown(state.exposureTime) },
      { label: "exposure", value: shown(state.exposure) },
      { label: "focal spot", value: shown(state.focalSpot) },
      { label: "filter", value: state.filtration ?? null },
    ],
  },
  {
    id: "detector",
    part: "detector",
    title: "Detector",
    rows: [
      { label: "source → detector", value: shown(state.sourceToDetector) },
      { label: "source → isocenter", value: shown(state.sourceToIsocenter) },
      { label: "projections", value: state.projections != null ? String(state.projections) : null },
    ],
  },
  {
    id: "gantry",
    part: "trajectory",
    title: "Gantry",
    rows: [
      { label: "acquisition", value: state.acquisition ? (CT_ACQUISITION[state.acquisition] ?? state.acquisition) : null },
      { label: "pitch", value: plain(state.pitch) },
      { label: "tilt", value: angleText(state.gantryTilt) },
      { label: "angle", value: angleText(state.gantryAngle) },
    ],
  },
  {
    id: "reconstruction",
    title: "Reconstruction",
    rows: [
      { label: "slice thickness", value: shown(state.sliceThickness) },
      { label: "kernel", value: state.convolutionKernel ?? null },
    ],
  },
  {
    id: "patient",
    title: "Dose & contrast",
    rows: [
      { label: "CTDIvol", value: shown(state.doseIndex) },
      { label: "contrast agent", value: state.contrastAgent ?? null },
    ],
  },
];
