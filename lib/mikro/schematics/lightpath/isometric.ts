import { boxSize, partCenter, type Axis, type ElementPart, type LayoutNode, type Vec3 } from "./lightPathLayout";

import {
  boxFaces,
  hull,
  project,
  type Face,
  type Point,
} from "../iso";

/**
 * The stand's 3D space on paper. The projection itself is shared with the
 * other acquisition schematics (rig, MR, CT) and lives in
 * `core/data/scene/metadata/schematics/iso.ts`; what is left here is what only
 * a light path draws — axis-aligned optics and the 45° folding plates.
 */
export { boxFaces, depth, hull, project, toPath } from "../iso";
export type { Face, Point } from "../iso";

const UNIT: Record<Axis, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const ACROSS: Record<Axis, [Vec3, Vec3]> = {
  x: [UNIT.y, UNIT.z],
  y: [UNIT.x, UNIT.z],
  z: [UNIT.x, UNIT.y],
};

const SEGMENTS = 28;

const ring = (center: Vec3, axis: Axis, radius: number): Point[] => {
  const [u, v] = ACROSS[axis];
  return Array.from({ length: SEGMENTS }, (_, index) => {
    const angle = (index / SEGMENTS) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    return project([
      center[0] + u[0] * cos + v[0] * sin,
      center[1] + u[1] * cos + v[1] * sin,
      center[2] + u[2] * cos + v[2] * sin,
    ]);
  });
};

/** A cylinder (or a cone's frustum) lying along an axis: its outline and the end facing the viewer. */
export const cylinderFaces = (
  center: Vec3,
  axis: Axis,
  direction: 1 | -1,
  radius: number,
  radiusEnd: number,
  length: number,
): Face[] => {
  const along = UNIT[axis];
  const end = (sign: number): Vec3 => [
    center[0] + along[0] * sign * (length / 2),
    center[1] + along[1] * sign * (length / 2),
    center[2] + along[2] * sign * (length / 2),
  ];
  // `radiusEnd` is the downstream end; every axis points towards the viewer,
  // so the +axis end is the one seen.
  const near = ring(end(1), axis, direction === 1 ? radiusEnd : radius);
  const far = ring(end(-1), axis, direction === 1 ? radius : radiusEnd);
  return [
    { shade: axis === "y" ? "right" : "left", points: hull([...near, ...far]) },
    { shade: axis === "y" ? "top" : "right", points: near },
  ];
};

/** The square of a folding element, at 45° between the arm and the optical axis. */
export const plateFace = ([cx, cy, cz]: Vec3, size: number): Face => {
  const diagonal = size / 2 / Math.SQRT2;
  const half = size / 2;
  const corners: Vec3[] = [
    [cx - diagonal, cy - diagonal, cz - half],
    [cx + diagonal, cy + diagonal, cz - half],
    [cx + diagonal, cy + diagonal, cz + half],
    [cx - diagonal, cy - diagonal, cz + half],
  ];
  return { shade: "flat", points: corners.map(project) };
};

/** One solid of an element, as the faces to paint, back to front. */
export const partFaces = (node: LayoutNode, part: ElementPart): Face[] => {
  if (part.shape === "plate") return [plateFace(node.position, part.size)];
  const center = partCenter(node, part.offset);
  if (part.shape === "box") return boxFaces(center, boxSize(node.axis, part.along, part.height, part.depth));
  return cylinderFaces(center, node.axis, node.direction, part.radius, part.radiusEnd ?? part.radius, part.length);
};
