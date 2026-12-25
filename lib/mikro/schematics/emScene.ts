import { ENERGY, COOL, type IsoScene, type SchematicDetail, type SchematicHotspot, type SchematicLabel, type SchematicShape, type SchematicSolid } from "./scene";
import { add, basisAcross, onCircle, project, scale, SPHERE_SQUASH, tubeFaces, type Point, type Vec3 } from "./iso";
import { degrees } from "./quantity";
import type { InspectRow, InspectSection } from "./inspection";

/**
 * An electron microscope as the column it is: the parts stand on one axis in
 * the order the beam meets them, the source on top. The beam floods the
 * specimen (TEM) or comes to a point on it (STEM, SEM); a stage that was
 * tilted is drawn tilted; an ion column points at the specimen from the side.
 * A part that was out of the beam, or a detector that did not record this,
 * is faint.
 */
export type EmPartKind =
  | "MICROSCOPE"
  | "SOURCE"
  | "LENS"
  | "APERTURE"
  | "CORRECTOR"
  | "MONOCHROMATOR"
  | "ENERGY_FILTER"
  | "PHASE_PLATE"
  | "DETECTOR"
  | "STAGE"
  | "ION_COLUMN"
  | "CUSTOM";

export type EmPartLike = {
  id: string;
  name: string;
  kind: EmPartKind;
  /** What a lens or an aperture is for: CONDENSER, OBJECTIVE, PROJECTOR. */
  role?: string | null;
  /** False: out of the beam, or a detector that did not record this. */
  used: boolean;
  /** The one or two settings written beside it. */
  caption?: string | null;
  /** STAGE: how far it was tilted. */
  tilt?: string | null;
  /** DETECTOR: it hears around the beam, not in it (a dark field ring). */
  annular?: boolean;
  details: SchematicDetail[];
  rows: InspectRow[];
};

export type EmStateLike = {
  mode?: string | null;
  /** In the order the beam meets them. */
  parts: readonly EmPartLike[];
  specimen?: { id: string; name: string; caption?: string | null; details: SchematicDetail[]; rows: InspectRow[] } | null;
};

export const EM_MODE: Record<string, string> = {
  TEM: "transmission",
  STEM: "scanning transmission",
  SEM: "scanning",
};

const KIND: Record<EmPartKind, string> = {
  MICROSCOPE: "microscope",
  SOURCE: "electron source",
  LENS: "lens",
  APERTURE: "aperture",
  CORRECTOR: "corrector",
  MONOCHROMATOR: "monochromator",
  ENERGY_FILTER: "energy filter",
  PHASE_PLATE: "phase plate",
  DETECTOR: "detector",
  STAGE: "stage",
  ION_COLUMN: "ion column",
  CUSTOM: "part",
};
export const emKind = ({ kind, role }: Pick<EmPartLike, "kind" | "role">): string =>
  role ? `${role.toLowerCase()} ${KIND[kind]}` : KIND[kind];

/** How tall, how wide and how wide open each kind is drawn. */
const SHAPE: Record<EmPartKind, { height: number; radius: number; bore?: number }> = {
  MICROSCOPE: { height: 0, radius: 0 },
  SOURCE: { height: 0.85, radius: 0.55 },
  LENS: { height: 0.38, radius: 0.95, bore: 0.42 },
  APERTURE: { height: 0.07, radius: 0.62, bore: 0.16 },
  CORRECTOR: { height: 0.7, radius: 0.72, bore: 0.34 },
  MONOCHROMATOR: { height: 0.4, radius: 0.6, bore: 0.25 },
  ENERGY_FILTER: { height: 0.62, radius: 0.85, bore: 0.3 },
  PHASE_PLATE: { height: 0.05, radius: 0.5, bore: 0.1 },
  DETECTOR: { height: 0.2, radius: 0.85 },
  STAGE: { height: 0.5, radius: 0.6 },
  ION_COLUMN: { height: 0, radius: 0 },
  CUSTOM: { height: 0.3, radius: 0.6 },
};
const GAP = 0.3;
/** Room under the last lens of a scanning microscope, where its detectors look in from the side. */
const CHAMBER = 0.55;

type Placed = { part: EmPartLike; y: number };

/** Kinds that stand beside the column, or around all of it. */
const ASIDE: ReadonlySet<EmPartKind> = new Set<EmPartKind>(["MICROSCOPE", "ION_COLUMN"]);

/** How wide the beam is at a height, on the way from one waist to the next. */
const beamOutline = (stops: readonly [number, number][]): Point[] => {
  const side = (sign: number) =>
    stops.map(([y, radius]): Point => {
      const [u, v] = project([0, y, 0]);
      return [u + sign * radius * SPHERE_SQUASH[0], v];
    });
  return [...side(-1), ...side(1).reverse()];
};

export const buildEmScene = (state: EmStateLike): IsoScene => {
  const { mode, parts, specimen } = state;
  const reflected = mode === "SEM";
  const column = parts.filter((part) => !ASIDE.has(part.kind));
  /** What looks at the specimen from the side: in a scanning microscope every detector does. */
  const beside = reflected ? column.filter((part) => part.kind === "DETECTOR") : [];
  const onAxis = column.filter((part) => !beside.includes(part));
  const stageAt = onAxis.findIndex((part) => part.kind === "STAGE");
  // Without a stage the specimen is where such a microscope has it: at the end
  // of a scanning one, before the objective of a transmission one.
  const objective = onAxis.findIndex((part) => part.kind === "LENS" && part.role === "OBJECTIVE");
  const firstDetector = onAxis.findIndex((part) => part.kind === "DETECTOR");
  const candidates = reflected ? [] : [objective, firstDetector].filter((index) => index >= 0);
  const specimenIndex = stageAt >= 0 ? stageAt : candidates.length > 0 ? candidates[0] : onAxis.length;

  // --- From the source down; then centred.
  const placed: Placed[] = [];
  let y = 0;
  let specimenY = 0;
  const makeRoom = () => {
    if (reflected) y -= CHAMBER;
    specimenY = y - SHAPE.STAGE.height / 2;
    y -= SHAPE.STAGE.height + GAP;
  };
  onAxis.forEach((part, index) => {
    if (index === specimenIndex) makeRoom();
    if (part.kind === "STAGE" && index === stageAt) {
      placed.push({ part, y: specimenY });
      return;
    }
    const { height } = SHAPE[part.kind];
    placed.push({ part, y: y - height / 2 });
    y -= height + GAP;
  });
  if (specimenIndex === onAxis.length) makeRoom();

  const shapes: SchematicShape[] = [];
  const labels: SchematicLabel[] = [];
  const hotspots: SchematicHotspot[] = [];

  const styleOf = (part: EmPartLike): SchematicSolid["style"] => (part.used ? "solid" : "ghost");
  const cylinder = (part: EmPartLike, suffix: string, from: Vec3, to: Vec3, r0: number, r1: number, bore?: number) => {
    const tube = tubeFaces(from, to, r0, r1, bore);
    shapes.push({ type: "solid", id: `${part.id}${suffix}`, part: part.id, faces: [tube.side, tube.cap], style: styleOf(part) });
  };
  const nameIt = (part: EmPartLike, at: Point, place: SchematicLabel["place"]) => {
    if (part.used && part.caption) labels.push({ id: part.id, part: part.id, at, place, text: part.caption });
  };
  const hover = (part: EmPartLike, at: Point) =>
    hotspots.push({ part: part.id, at, hover: { title: part.name, kind: emKind(part), details: part.details } });

  const stage = parts.find((part) => part.kind === "STAGE");
  const tilt = ((degrees(stage?.tilt) ?? 0) * Math.PI) / 180;
  /** The specimen's normal: the holder comes in along x and turns about it. */
  const normal: Vec3 = [0, Math.cos(tilt), Math.sin(tilt)];
  const centre: Vec3 = [0, specimenY, 0];

  const drawSpecimen = () => {
    const wide = reflected ? 0.55 : 0.42;
    if (stage) {
      const rod = tubeFaces(add(centre, [wide, 0, 0]), add(centre, [2.1, 0, 0]), 0.1, 0.13);
      shapes.push({ type: "solid", id: "holder", part: stage.id, faces: [rod.side, rod.cap], style: styleOf(stage) });
      const plate = tubeFaces(add(centre, scale(normal, reflected ? -0.24 : -0.05)), add(centre, scale(normal, -0.01)), wide, wide);
      shapes.push({ type: "solid", id: "plate", part: stage.id, faces: [plate.side, plate.cap], style: styleOf(stage) });
      nameIt(stage, project(add(centre, [2.1, 0, 0])), "right");
      hover(stage, project(add(centre, [1.5, 0, 0])));
    }
    const section = tubeFaces(centre, add(centre, scale(normal, 0.05)), wide * 0.72, wide * 0.72);
    shapes.push({
      type: "solid",
      id: "specimen",
      part: specimen?.id ?? "specimen",
      faces: [section.side, section.cap],
      style: specimen ? "tint" : "ghost",
      color: specimen ? COOL : undefined,
    });
    if (specimen?.caption) {
      labels.push({ id: "specimen", part: specimen.id, ...(reflected
          ? { at: project(add(centre, [0, -wide, 0])), place: "below" as const }
          : { at: project(add(centre, [-wide, 0, wide])), place: "left" as const }),
        text: specimen.caption });
    }
    if (specimen) {
      hotspots.push({ part: specimen.id, at: project(centre), hover: { title: specimen.name, kind: "specimen", details: specimen.details } });
    }
  };

  // --- Bottom to top: what stands higher is in front.
  const bottomUp = [...placed].reverse();
  let specimenDrawn = false;
  const above = bottomUp.filter(({ y: at }) => at > specimenY).map(({ part }) => part);
  const below = placed.filter(({ y: at }) => at < specimenY).map(({ part }) => part);
  /**
   * Captions change sides, as the parts stand closer than two lines of text.
   * The specimen's is on the left and its holder on the right, so what is next
   * to them takes the other side. Beside a block, the detectors are on the left.
   */
  const onLeft = (part: EmPartLike) =>
    !reflected && (above.includes(part) ? above.indexOf(part) % 2 === 1 : below.indexOf(part) % 2 === 0);
  bottomUp.forEach(({ part, y: at }) => {
    if (!specimenDrawn && at >= specimenY) {
      specimenDrawn = true;
      drawSpecimen();
    }
    if (part.kind === "STAGE") return;
    const { height, radius, bore } = SHAPE[part.kind];
    const [low, high]: [Vec3, Vec3] = [[0, at - height / 2, 0], [0, at + height / 2, 0]];
    if (part.kind === "SOURCE") cylinder(part, "", low, high, radius, radius * 0.55);
    else if (part.kind === "DETECTOR") cylinder(part, "", low, high, radius, radius, part.annular ? radius * 0.45 : undefined);
    else cylinder(part, "", low, high, radius, radius, bore);
    const left = onLeft(part);
    const edge = project([0, at, 0]);
    nameIt(part, [edge[0] + (left ? -1 : 1) * radius * SPHERE_SQUASH[0], edge[1]], left ? "left" : "right");
    hover(part, edge);
  });
  if (!specimenDrawn) drawSpecimen();

  // --- The beam, over the column as a cutaway.
  const source = placed.find(({ part }) => part.kind === "SOURCE");
  const focused = mode === "STEM" || mode === "SEM";
  if (mode || source) {
    const top = source ? source.y - SHAPE.SOURCE.height / 2 : (placed[0]?.y ?? specimenY + 1) + 0.4;
    const lenses = placed.filter(({ part }) => part.kind === "LENS");
    const stops: [number, number][] = [[top, 0.03]];
    for (const { y: at } of lenses.filter((lens) => lens.y > specimenY)) stops.push([at, 0.26]);
    stops.push([specimenY, focused ? 0.02 : 0.2]);
    if (!reflected) {
      const listening = placed.filter(({ part }) => part.kind === "DETECTOR" && part.used);
      const end = Math.min(...(listening.length > 0 ? listening : placed).map(({ y: at }) => at));
      for (const { y: at } of lenses.filter((lens) => lens.y < specimenY)) stops.push([at, 0.24]);
      if (end < specimenY) stops.push([end + SHAPE.DETECTOR.height / 2, focused ? 0.6 : 0.5]);
    }
    shapes.push({ type: "line", id: "beam", part: "beam", points: beamOutline(stops), closed: true, color: ENERGY, width: 0.8, opacity: 0.8, fill: ENERGY, fillOpacity: 0.22 });
  }

  // --- Beside a scanning microscope's specimen: what comes back is heard there.
  beside.forEach((part, index) => {
    const turn = Math.PI * (index % 2 === 0 ? 1 : 0.5) + Math.floor(index / 2) * 0.5;
    const lift = 0.45 + Math.floor(index / 2) * 0.35;
    const out: Vec3 = [Math.cos(turn) * 1.25, lift, Math.sin(turn) * 1.25];
    const at = add(centre, out);
    const towards = scale(out, -0.22);
    if (part.used) {
      shapes.push({ type: "line", id: `${part.id}-signal`, part: part.id, points: [project(add(centre, [0, 0.05, 0])), project(add(at, towards))], color: ENERGY, width: 1, dashed: true, arrow: true });
    }
    cylinder(part, "", add(at, scale(out, 0.35)), add(at, towards), 0.3, 0.3);
    const [u, v] = project(add(at, scale(out, 0.35)));
    nameIt(part, [u - 0.3 * SPHERE_SQUASH[0], v], "left");
    hover(part, project(at));
  });

  // --- Ion columns, from the side onto the same spot.
  parts.filter((part) => part.kind === "ION_COLUMN").forEach((part, index) => {
    const away: Vec3 = [0.79, 0.62 + index * 0.2, 0];
    const near = add(centre, scale(away, 0.95));
    const far = add(centre, scale(away, 2.4));
    if (part.used) {
      shapes.push({ type: "line", id: `${part.id}-ions`, part: part.id, points: [project(near), project(centre)], color: ENERGY, width: 1.2, dashed: true });
    }
    cylinder(part, "", near, far, 0.16, 0.36);
    const basis = basisAcross(away);
    nameIt(part, project(onCircle(far, basis, 0.36, 0)), "right");
    hover(part, project(scale(add(near, far), 0.5)));
  });

  const names = parts.filter((part) => part.used && part.caption).map((part) => part.caption);
  const aria = ["Electron microscope", mode && (EM_MODE[mode] ?? mode), ...names].filter(Boolean).join(", ");
  return { shapes, labels, hotspots, aria };
};

/** Every part with everything on record about it (`SchematicInspector`). */
export const inspectEm = ({ mode, parts, specimen }: EmStateLike): InspectSection[] => [
  { id: "mode", title: "Imaging", part: "beam", rows: [{ label: "mode", value: mode ? `${mode} (${EM_MODE[mode] ?? mode})` : null }] },
  ...parts.map((part) => ({ id: part.id, part: part.id, title: part.name, kind: emKind(part), rows: part.rows })),
  ...(specimen ? [{ id: specimen.id, part: specimen.id, title: specimen.name, kind: "specimen", rows: specimen.rows }] : []),
];
