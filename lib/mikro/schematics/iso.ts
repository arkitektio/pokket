/**
 * The isometric paper every acquisition schematic is drawn on — mikro's light
 * path, and the rig, MR and CT spokes beside it. One projection for all of
 * them is what makes them read as one family: a view from the front right,
 * above, with no perspective, flatter than a true isometric (22° rather than
 * 30°) because the panels they sit in are wider than they are tall.
 *
 * Space: x to the right, y up, z towards the viewer.
 */

export type Vec3 = [number, number, number];
export type Point = [number, number];
export type Axis = "x" | "y" | "z";

const ANGLE = (22 * Math.PI) / 180;
const COS = Math.cos(ANGLE);
const SIN = Math.sin(ANGLE);

export const project = ([x, y, z]: Vec3): Point => [(x - z) * COS, (x + z) * SIN - y];

/** How near a point is to the viewer; larger is nearer. */
export const depth = ([x, y, z]: Vec3): number => x + y + z;

/** The direction the viewer looks back along (towards them). */
export const TOWARDS_VIEWER: Vec3 = [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)];

/**
 * A painted surface. `holes` are cut out of it (even-odd), which is how a
 * bore or a gantry's opening is drawn: one face, not a ring of slivers.
 */
export type Face = {
  points: Point[];
  shade: "top" | "right" | "left" | "flat";
  holes?: Point[][];
};

/** Paint per face: how much of the ink colour a surface takes. */
export const SHADE: Record<Face["shade"], number> = { top: 0.34, right: 0.2, left: 0.11, flat: 0.3 };

/** The three faces of an axis-aligned box the viewer can see. */
export const boxFaces = ([cx, cy, cz]: Vec3, [sx, sy, sz]: Vec3): Face[] => {
  const [x0, x1] = [cx - sx / 2, cx + sx / 2];
  const [y0, y1] = [cy - sy / 2, cy + sy / 2];
  const [z0, z1] = [cz - sz / 2, cz + sz / 2];
  const face = (shade: Face["shade"], corners: Vec3[]): Face => ({ shade, points: corners.map(project) });
  return [
    face("left", [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]),
    face("right", [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]),
    face("top", [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]),
  ];
};

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossV = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Two unit vectors spanning the plane normal to `axis`. */
export const basisAcross = (axis: Vec3): [Vec3, Vec3] => {
  const n = normalize(axis);
  const helper: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = normalize(crossV(helper, n));
  const v = crossV(n, u);
  return [u, v];
};

export const SEGMENTS = 36;

/** A point on the circle of `radius` about `center` in the plane (u, v), at `angle`. */
export const onCircle = (center: Vec3, [u, v]: [Vec3, Vec3], radius: number, angle: number): Vec3 =>
  add(center, add(scale(u, Math.cos(angle) * radius), scale(v, Math.sin(angle) * radius)));

/** A circle in 3D (normal `axis`), as projected points. */
export const ring = (center: Vec3, axis: Vec3, radius: number, segments = SEGMENTS): Point[] => {
  const basis = basisAcross(axis);
  return Array.from({ length: segments }, (_, index) =>
    project(onCircle(center, basis, radius, (index / segments) * Math.PI * 2)),
  );
};

/** An arc of that circle from `from` to `to` (radians, in the (u, v) basis). */
export const arc = (
  center: Vec3,
  basis: [Vec3, Vec3],
  radius: number,
  from: number,
  to: number,
  segments = 16,
): Vec3[] =>
  Array.from({ length: segments + 1 }, (_, index) =>
    onCircle(center, basis, radius, from + ((to - from) * index) / segments),
  );

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Convex hull (monotone chain): the outline of a solid from its rim points. */
export const hull = (points: Point[]): Point[] => {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const half = (input: Point[]) => {
    const chain: Point[] = [];
    for (const point of input) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
};

/**
 * A cylinder or frustum along any axis: its silhouette and the end cap the
 * viewer sees. `radiusFrom` sits at `from`, `radiusTo` at `to`. With a
 * `bore` radius the visible cap is an annulus — the face of a magnet or a
 * gantry, the opening cut out.
 */
export const tubeFaces = (
  from: Vec3,
  to: Vec3,
  radiusFrom: number,
  radiusTo: number,
  bore?: number,
): { side: Face; cap: Face; farCap: Point[] } => {
  const axis: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const ringFrom = ring(from, axis, radiusFrom);
  const ringTo = ring(to, axis, radiusTo);
  // The end whose outward normal faces the viewer is the one seen.
  const toIsNear = dot(axis, TOWARDS_VIEWER) >= 0;
  const [nearCenter, nearRing, nearRadius] = toIsNear
    ? [to, ringTo, radiusTo]
    : [from, ringFrom, radiusFrom];
  const farCenter = toIsNear ? from : to;
  return {
    side: { shade: "left", points: hull([...ringFrom, ...ringTo]) },
    cap: {
      shade: "flat",
      points: nearRing,
      holes: bore && bore < nearRadius ? [ring(nearCenter, axis, bore)] : undefined,
    },
    farCap: bore ? ring(farCenter, axis, bore) : [],
  };
};

/**
 * A sphere's outline. `project` is a parallel projection but not an
 * orthonormal one (its rows are (COS, 0, −COS) and (SIN, −1, SIN), orthogonal
 * with lengths √2·COS and √(2·SIN² + 1)), so the silhouette is an axis-aligned
 * ellipse with those semi-axes times the radius.
 */
export const SPHERE_SQUASH: Point = [Math.SQRT2 * COS, Math.sqrt(2 * SIN * SIN + 1)];

export const sphereOutline = (center: Vec3, radius: number, segments = SEGMENTS): Point[] => {
  const [cu, cv] = project(center);
  return Array.from({ length: segments }, (_, index) => {
    const angle = (index / segments) * Math.PI * 2;
    return [
      cu + Math.cos(angle) * radius * SPHERE_SQUASH[0],
      cv + Math.sin(angle) * radius * SPHERE_SQUASH[1],
    ] as Point;
  });
};

export const toPath = (points: Point[], closed = true): string =>
  points.map(([u, v], index) => `${index === 0 ? "M" : "L"}${u.toFixed(3)} ${v.toFixed(3)}`).join(" ") +
  (closed ? " Z" : "");

/** A face's outline and holes as one even-odd path. */
export const facePath = (face: Face): string =>
  [toPath(face.points), ...(face.holes ?? []).map((hole) => toPath(hole))].join(" ");

export type Frame = { x: number; y: number; width: number; height: number };

/** A name in a drawing: written from `at` to the right, up to it from the left, or around it. */
export type FramedText = { at: Point; text: string; side: "left" | "right" | "middle" };

/** The narrowest a drawing usually gets, in pixels: the metadata panel of a viewer. */
const PANEL_WIDTH = 264;
/** Of the 9px mono every name is written in. */
const CHARACTER = 5.45;
/** Longer names are cut with an ellipsis. */
export const LABEL_WIDTH = 150;

/**
 * What of a drawing's space to show: all of its points and, as text keeps its
 * size however small the drawing gets, as much beside them as the names need.
 * Padded to an allowed shape rather than letterboxed, so a place in the frame
 * is the same fraction of the element on screen.
 */
export const fitFrame = (
  points: readonly Point[],
  texts: readonly FramedText[],
  { minAspect, maxAspect, padding }: { minAspect: number; maxAspect: number; padding: number },
): Frame => {
  if (points.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  const top = Math.min(...points.map((point) => point[1])) - padding;
  // Names hang under their part.
  const tall = Math.max(...points.map((point) => point[1])) + padding * 2 - top;
  const left = Math.min(...points.map((point) => point[0])) - padding;
  const right = Math.max(...points.map((point) => point[0])) + padding;
  const shaped = (from: number, to: number): Frame => {
    const width = to - from;
    if (width / tall < minAspect) {
      const wider = tall * minAspect;
      return { x: from - (wider - width) / 2, y: top, width: wider, height: tall };
    }
    if (width / tall <= maxAspect) return { x: from, y: top, width, height: tall };
    const taller = width / maxAspect;
    return { x: from, y: top - (taller - tall) / 2, width, height: taller };
  };
  // A wider frame makes a name wider in it: a few rounds settle that.
  let frame = shaped(left, right);
  for (let round = 0; round < 8; round += 1) {
    const spans = texts.map(({ at, text, side }) => {
      const wide = (Math.min(text.length * CHARACTER, LABEL_WIDTH) * frame.width) / PANEL_WIDTH;
      const from = at[0] - (side === "right" ? 0 : side === "left" ? wide : wide / 2);
      return [from, from + wide];
    });
    frame = shaped(Math.min(left, ...spans.map(([from]) => from)), Math.max(right, ...spans.map(([, to]) => to)));
  }
  return frame;
};
