import type { LightPath, PartKind, PathBeam, PathElement, Phase } from "./lightPathModel";

/**
 * Where everything of a light path stands, in one 3D space: x to the right,
 * y up, z towards the viewer. The isometric drawing and the three.js view
 * are both built from this, so they cannot disagree about where a part is.
 *
 * The parts are put in an order that explains them, on the stand of an
 * inverted microscope: the sample on the stage, the objective under it, the
 * illumination coming in from the left onto the cube, or higher up where it
 * joins the axis above that, the detection leaving to the right one level
 * lower. Light that does not pass the objective comes from above the stage
 * when it is itself what is seen (transmitted light), and from the side when
 * it only excites (a light sheet). A branch that goes around the sample stands
 * beside the arm it left.
 *
 * Where a pose is on record for every element, they can be laid out by those
 * instead. That is asked for, never the default: true distances leave little
 * to read.
 */

export type Vec3 = [number, number, number];
export type Axis = "x" | "y" | "z";

export type LayoutNode = {
  id: string;
  entry: PathElement;
  position: Vec3;
  /** The axis the beam passes the element along. */
  axis: Axis;
  /** +1 when the light travels along `axis`, -1 against it. */
  direction: 1 | -1;
  /** Wavelength of the light leaving it, when the graph states one. */
  nm: number | null;
  /** How its mirror stands: two directions in its plane. */
  mirror: MirrorPlane;
};

export type MirrorPlane = { along: Vec3; across: Vec3 };

export type LayoutBeam = {
  id: string;
  beam: PathBeam;
  phase: Phase;
  nm: number | null;
  points: Vec3[];
};

/** A part of the stand nobody recorded: context, drawn faintly. */
export type GhostPart = {
  id: "stage" | "body" | "base" | "cube" | "turn" | "port" | "pillar";
  center: Vec3;
  /** Extent along x, y, z. */
  size: Vec3;
};

export type LightPathLayout = {
  nodes: LayoutNode[];
  beams: LayoutBeam[];
  ghost: GhostPart[];
  /** Laid out from recorded poses rather than on the generic stand. */
  posed: boolean;
  /** Every element has a pose on record, so it could be. */
  canBePosed: boolean;
  /** Stand units per millimetre of pose, when posed. */
  mmScale: number | null;
};

/** Distance between neighbours along an arm, and along the optical axis. */
export const ARM_STEP = 1.25;
export const AXIS_STEP = 0.85;
/** The same over the stage, where a source hangs by its length. */
const ABOVE_STEP = 1.1;
const LANE_STEP = 0.9;
/** What meets an arm square stands a little further off, clear of the names along it. */
const TURNED_GAP = 0.3;
/** How far a branch around the sample stands off the arm it left. */
const SIDE_STEP = 1.9;
export const STAGE_Y = 3;
/** How far the two passes of a shared stretch are drawn apart. */
const PASS_OFFSET = 0.07;

const FOLDING: ReadonlySet<PartKind> = new Set<PartKind>(["MIRROR", "BEAM_SPLITTER"]);

/** 1-based rank of each distinct order, nearest the sample first. */
const ranks = (entries: PathElement[]): Map<number, number> => {
  const orders = [...new Set(entries.map((entry) => entry.order))].sort((a, b) => a - b);
  return new Map(orders.map((order, index) => [order, index + 1]));
};

/**
 * How far off the middle of an arm each element stands. Each is in line with
 * what it feeds (on the way out: what feeds it), so a laser and the plate in
 * front of it share one straight line; those that would stand in one place
 * are moved apart, evenly.
 */
const laneOffsets = (entries: PathElement[], beams: readonly PathBeam[], phase: Phase): Map<string, number> => {
  const offsets = new Map<string, number>();
  const nearer = (id: string): number[] =>
    beams.flatMap((beam) => {
      if (beam.phase !== phase) return [];
      const [here, there] = phase === "illumination" ? [beam.from, beam.to] : [beam.to, beam.from];
      const offset = here === id ? offsets.get(there) : undefined;
      return offset === undefined ? [] : [offset];
    });
  const mean = (numbers: number[]) => numbers.reduce((all, one) => all + one, 0) / Math.max(1, numbers.length);

  for (const order of [...new Set(entries.map((entry) => entry.order))].sort((a, b) => a - b)) {
    const wanted = entries
      .filter((entry) => entry.order === order)
      .map((entry) => ({ entry, offset: mean(nearer(entry.id)) }))
      .sort((a, b) => a.offset - b.offset || a.entry.lane - b.entry.lane);
    let groups = wanted.map((one) => [one]);
    const middle = (group: typeof wanted) => mean(group.map((one) => one.offset));
    const reach = (group: typeof wanted) => ((group.length - 1) / 2) * LANE_STEP;
    for (let index = 1; index < groups.length; ) {
      const [before, here] = [groups[index - 1], groups[index]];
      const gap = middle(here) - reach(here) - (middle(before) + reach(before));
      if (gap >= LANE_STEP - 1e-6) {
        index += 1;
        continue;
      }
      groups = [...groups.slice(0, index - 1), [...before, ...here], ...groups.slice(index + 1)];
      index = Math.max(1, index - 1);
    }
    for (const group of groups) {
      group.forEach(({ entry }, index) =>
        offsets.set(entry.id, middle(group) - reach(group) + index * LANE_STEP),
      );
    }
  }
  return offsets;
};

const wasOff = ({ element }: PathElement): number => (element.when ? 1 : 0);

type Turned = { entry: PathElement; meets: string; step: number; side: 1 | -1; place: number };

/**
 * What meets its arm at a right angle: of two or three that share a mirror or
 * a splitter, the longest way goes straight on and the others come in from the
 * side, as they do on a table: first of all what was not on for the picture.
 * `step` is how far along that way, `side` which.
 */
const turnedOff = (
  entries: PathElement[],
  beams: readonly PathBeam[],
  phase: Phase,
  side: 1 | -1,
): Map<string, Turned> => {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const farther = new Map<string, PathElement[]>();
  for (const entry of [...entries].sort((a, b) => a.order - b.order || a.lane - b.lane)) {
    const nearest = beams
      .filter((beam) => beam.phase === phase)
      .map((beam) => (phase === "illumination" ? [beam.from, beam.to] : [beam.to, beam.from]))
      .find(([here, there]) => here === entry.id && (byId.get(there)?.order ?? Infinity) < entry.order)?.[1];
    if (nearest) farther.set(nearest, [...(farther.get(nearest) ?? []), entry]);
  }
  const reach = (id: string): number =>
    Math.max(0, ...(farther.get(id) ?? []).map((entry) => 1 + reach(entry.id)));

  const turned = new Map<string, Turned>();
  for (const meets of [...entries].sort((a, b) => a.order - b.order)) {
    const met = farther.get(meets.id) ?? [];
    const alone = !entries.some(
      (other) => other !== meets && other.order === meets.order && !turned.has(other.id),
    );
    if (!FOLDING.has(meets.kind) || !alone || turned.has(meets.id) || met.length < 2 || met.length > 3) continue;
    const [, ...others] = [...met].sort((a, b) => wasOff(a) - wasOff(b) || reach(b.id) - reach(a.id));
    others.forEach((first, index) => {
      let here = [first];
      for (let step = 1; here.length > 0; step += 1) {
        here.forEach((entry, place) =>
          turned.set(entry.id, {
            entry,
            meets: meets.id,
            step,
            side: index === 0 ? side : (-side as 1 | -1),
            place: place - (here.length - 1) / 2,
          }),
        );
        here = here.flatMap((entry) => farther.get(entry.id) ?? []);
      }
    });
  }
  return turned;
};

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const AXES: readonly Axis[] = ["x", "y", "z"];

/** The axis a direction mostly runs along, and which way. Null: it is no direction. */
const mostly = (way: Vec3): { axis: Axis; direction: 1 | -1 } | null => {
  const index = way.reduce((best, one, at) => (Math.abs(one) > Math.abs(way[best]) ? at : best), 0);
  return way[index] === 0 ? null : { axis: AXES[index], direction: way[index] > 0 ? 1 : -1 };
};

const unit = ({ axis, direction }: { axis: Axis; direction: 1 | -1 }): Vec3 =>
  AXES.map((one) => (one === axis ? direction : 0)) as Vec3;

/** Which way an element looks where its place alone does not say: with the light, an objective at the sample. */
const facing = (
  entry: PathElement,
  beams: readonly PathBeam[],
  at: ReadonlyMap<string, Vec3>,
): { axis: Axis; direction: 1 | -1 } => {
  const way = (beam: PathBeam | undefined): Vec3 | null =>
    beam ? minus(at.get(beam.to)!, at.get(beam.from)!) : null;
  const leaving = beams.filter((beam) => beam.from === entry.id);
  const arriving = beams.filter((beam) => beam.to === entry.id);
  const lights = leaving.find((beam) => beam.phase === "illumination");
  const seen = way(arriving.find((beam) => beam.phase === "detection"));
  const ways =
    entry.kind === "OBJECTIVE"
      ? [way(lights), seen && minus([0, 0, 0], seen)]
      : entry.arm === "sample"
        ? [way(arriving[0]), way(leaving[0])]
        : [way(leaving[0]), way(arriving[0])];
  for (const one of ways) {
    const found = one && mostly(one);
    if (found) return found;
  }
  return { axis: "x", direction: 1 };
};

const SOURCES: ReadonlySet<PartKind> = new Set<PartKind>(["LASER", "LAMP", "OTHER_SOURCE"]);
const DETECTORS: ReadonlySet<PartKind> = new Set<PartKind>(["DETECTOR", "CCD"]);

/** How far from its middle an element's housing goes, with the light (1) or against it (-1). */
const housing = (kind: PartKind, side: 1 | -1): number =>
  Math.max(
    ...ELEMENT_PARTS[kind].map((part) =>
      part.shape === "plate"
        ? 0
        : side * (part.offset ?? 0) + (part.shape === "box" ? part.along : part.length) / 2,
    ),
  );

/** Light leaves a source where it comes out, and ends at the front of a detector: not in the middle of either. */
const outside = (points: Vec3[], from: LayoutNode, to: LayoutNode): Vec3[] => {
  const moved = [...points];
  const last = moved.length - 1;
  const trim = (index: number, neighbour: number, node: LayoutNode, side: 1 | -1) => {
    const way = unit(node).map((one) => one * side) as Vec3;
    const edge = moved[index].map((one, axis) => one + way[axis] * housing(node.entry.kind, side)) as Vec3;
    // Closer together than they are drawn large: there is no gap to draw a beam in.
    if (dot(minus(moved[neighbour], edge), way) > 0) moved[index] = edge;
  };
  if (SOURCES.has(from.entry.kind)) trim(0, 1, from, 1);
  if (DETECTORS.has(to.entry.kind)) trim(last, last - 1, to, -1);
  return moved;
};

const UPRIGHT: MirrorPlane = { along: [Math.SQRT1_2, Math.SQRT1_2, 0], across: [0, 0, 1] };

/** A mirror stands so that the light which turns a corner at it does. */
const mirrorAt = (id: string, beams: readonly LayoutBeam[]): MirrorPlane => {
  for (const arriving of beams.filter(({ beam }) => beam.to === id)) {
    const before = mostly(minus(arriving.points[arriving.points.length - 1], arriving.points[arriving.points.length - 2]));
    for (const leaving of beams.filter(({ beam }) => beam.from === id && beam.phase === arriving.phase)) {
      const after = mostly(minus(leaving.points[1], leaving.points[0]));
      if (!before || !after || before.axis === after.axis) continue;
      const [a, b] = [unit(before), unit(after)];
      return {
        along: a.map((one, index) => (one + b[index]) * Math.SQRT1_2) as Vec3,
        across: AXES.map((axis) => (axis === before.axis || axis === after.axis ? 0 : 1)) as Vec3,
      };
    }
  }
  return UPRIGHT;
};

/** Beams from where light comes out to where it goes in, and every mirror turned to them. */
const joined = (
  placed: Omit<LayoutNode, "mirror">[],
  beams: LayoutBeam[],
): { nodes: LayoutNode[]; beams: LayoutBeam[] } => {
  const nodes = placed.map((node) => ({ ...node, mirror: mirrorAt(node.id, beams) }));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return {
    nodes,
    beams: beams.map((one) => ({
      ...one,
      points: outside(one.points, byId.get(one.beam.from)!, byId.get(one.beam.to)!),
    })),
  };
};

/** Poses are millimetres; the stand is fitted to the view, uniformly. */
const posedPositions = (path: LightPath): { at: Map<string, Vec3>; mmScale: number } | null => {
  const raw = new Map<string, Vec3>();
  for (const { id, element } of path.elements) {
    const position = element.pose?.position;
    if (position?.x == null || position.y == null || position.z == null) return null;
    raw.set(id, [position.x, position.y, position.z]);
  }
  if (raw.size < 2) return null;
  const axes = [0, 1, 2] as const;
  const min = axes.map((axis) => Math.min(...[...raw.values()].map((point) => point[axis])));
  const max = axes.map((axis) => Math.max(...[...raw.values()].map((point) => point[axis])));
  const span = Math.max(...axes.map((axis) => max[axis] - min[axis]));
  // Every element in one spot is a pose nobody filled in, not a layout.
  if (span === 0) return null;
  const mmScale = (ARM_STEP * Math.max(2, raw.size - 1)) / span;
  const at = new Map(
    [...raw].map(([id, point]) => [
      id,
      axes.map((axis) => (point[axis] - (min[axis] + max[axis]) / 2) * mmScale) as Vec3,
    ]),
  );
  return { at, mmScale };
};

const onAxis = (point: Vec3) => point[0] === 0 && point[2] === 0;

/** Light runs along the stand's axes: a beam leaving the axis turns a corner. */
const route = (from: Vec3, to: Vec3): Vec3[] => {
  if (from[1] === to[1] || onAxis(from) === onAxis(to)) return [from, to];
  const off = onAxis(from) ? to : from;
  return [from, [0, off[1], 0], to];
};

/**
 * Whether light that only excites came in across the way the sample is looked
 * at. No recording says so in words: poses on record do, and without them it
 * is taken to, as light that shares no objective with what is seen of it does
 * in a light sheet.
 */
const comesAside = (path: LightPath, at: ReadonlyMap<string, Vec3> | undefined): boolean => {
  if (!path.aside || !at) return path.aside;
  const samples = new Set(path.elements.filter(({ arm }) => arm === "sample").map(({ id }) => id));
  const shared = new Set(path.elements.filter(({ arm }) => arm === "shared").map(({ id }) => id));
  const lit = path.beams.find(
    (beam) => beam.phase === "illumination" && samples.has(beam.to) && !shared.has(beam.from),
  );
  const seen = path.beams.find((beam) => beam.phase === "detection" && samples.has(beam.from));
  if (!lit || !seen) return path.aside;
  const [into, out] = [lit, seen].map((beam) => minus(at.get(beam.to)!, at.get(beam.from)!));
  const lengths = Math.sqrt(dot(into, into) * dot(out, out));
  return lengths === 0 || Math.abs(dot(into, out)) / lengths < Math.SQRT1_2;
};

/** What lights the sample by itself where other light comes through the objective: a lamp above the stage. */
const lightsDirectly = (path: LightPath): Set<string> => {
  const armOf = new Map(path.elements.map(({ id, arm }) => [id, arm]));
  const onward = (id: string) =>
    path.beams.filter((beam) => beam.phase === "illumination" && beam.from === id).map((beam) => beam.to);
  const meets = (start: string): Set<string | undefined> => {
    const met = new Set([start]);
    for (const id of met) if (armOf.get(id) === "illumination") onward(id).forEach((to) => met.add(to));
    return new Set([...met].map((id) => armOf.get(id)));
  };
  return new Set(
    path.elements.flatMap(({ id, arm }) => {
      if (arm !== "illumination") return [];
      const arms = meets(id);
      return arms.has("sample") && !arms.has("shared") ? [id] : [];
    }),
  );
};

export const layoutLightPath = (path: LightPath, { byPose = false } = {}): LightPathLayout => {
  const leaving = new Map<string, number | null>();
  for (const beam of path.beams) {
    if (beam.faint && leaving.has(beam.from)) continue;
    if (beam.nm !== null || !leaving.has(beam.from)) leaving.set(beam.from, beam.nm);
  }

  const posed = posedPositions(path);
  if (posed && byPose) {
    return {
      ...joined(
        path.elements.map((entry) => ({
          id: entry.id,
          entry,
          position: posed.at.get(entry.id)!,
          ...facing(entry, path.beams, posed.at),
          nm: leaving.get(entry.id) ?? null,
        })),
        path.beams.map((beam) => ({
          id: beam.id,
          beam,
          phase: beam.phase,
          nm: beam.nm,
          points: [posed.at.get(beam.from)!, posed.at.get(beam.to)!],
        })),
      ),
      ghost: [],
      posed: true,
      canBePosed: true,
      mmScale: posed.mmScale,
    };
  }

  const aside = comesAside(path, posed?.at);
  const of = (arm: PathElement["arm"]) => path.elements.filter((entry) => entry.arm === arm);
  const shared = of("shared");
  const illumination = of("illumination");
  const detection = of("detection");
  const samples = of("sample");
  const side = of("side");
  const loose = of("loose");

  const sharedRank = ranks(shared);
  const deepest = shared.reduce<PathElement | null>(
    (best, entry) => (best === null || entry.order > best.order ? entry : best),
    null,
  );
  // The cube: where the illumination meets the axis. A recorded mirror or
  // splitter at the foot of the axis is it; otherwise the place is a ghost.
  const recordedFold = path.epi && deepest !== null && FOLDING.has(deepest.kind);
  const foldY = recordedFold
    ? STAGE_Y - AXIS_STEP * sharedRank.get(deepest!.order)!
    : STAGE_Y - AXIS_STEP * (sharedRank.size + 1);
  // Emission passes the cube and leaves one level further down.
  const exitY = path.epi ? foldY - AXIS_STEP * 1.15 : foldY;

  const positions = new Map<string, Vec3>();
  const nodes: Omit<LayoutNode, "mirror">[] = [];
  const place = (entry: PathElement, position: Vec3, axis: Axis, direction: 1 | -1) => {
    positions.set(entry.id, position);
    nodes.push({ id: entry.id, entry, position, axis, direction, nm: leaving.get(entry.id) ?? null });
  };

  for (const entry of samples) {
    place(entry, [(entry.lane - (samples.length - 1) / 2) * LANE_STEP * 1.4, STAGE_Y, 0], "y", 1);
  }
  for (const entry of shared) {
    // The objective points up at the sample. Two at one height stand side by side.
    const beside = shared.filter((other) => other.order === entry.order).length;
    const x = (entry.lane - (beside - 1) / 2) * LANE_STEP;
    place(entry, [x, STAGE_Y - AXIS_STEP * sharedRank.get(entry.order)!, 0], "y", 1);
  }

  /** What comes in, or goes out, at a right angle to its arm. */
  const placeTurned = (turned: Map<string, Turned>, phase: Phase, upright = false) => {
    for (const { entry, meets, step, side, place: beside } of turned.values()) {
      const [x, y, z] = positions.get(meets)!;
      const [off, along] = [side * (step + TURNED_GAP) * ARM_STEP, beside * LANE_STEP];
      // Towards the arm on the way in, away from it on the way out.
      const direction = (phase === "illumination" ? -side : side) as 1 | -1;
      if (upright) place(entry, [x + off, y + along, z], "x", direction);
      else place(entry, [x + along, y, z + off], "z", direction);
    }
  };

  /** How high light comes in: at the cube, unless it joins the axis at a part above that. */
  const joinsAt = (start: string): number => {
    const met = new Set([start]);
    const heights: number[] = [];
    for (const id of met) {
      for (const { phase, from, to } of path.beams) {
        if (phase !== "illumination" || from !== id) continue;
        if (illumination.some((entry) => entry.id === to)) met.add(to);
        else if (shared.some((entry) => entry.id === to)) heights.push(positions.get(to)![1]);
      }
    }
    return recordedFold && heights.length > 0 ? Math.min(...heights) : foldY;
  };

  const direct = path.epi ? lightsDirectly(path) : new Set(illumination.map((entry) => entry.id));
  const above = !path.epi && !aside;
  /** One arm of what comes in: how many steps long, and how far its parts are off its middle. */
  const placeArm = (entries: PathElement[], from: "axis" | "side" | "above", height = foldY) => {
    // Light from above has the room beside it on the other side than an arm on the table.
    const turned = turnedOff(entries, path.beams, "illumination", from === "above" ? -1 : 1);
    const inLine = entries.filter((entry) => !turned.has(entry.id));
    const rankOf = ranks(inLine);
    const laneOf = laneOffsets(inLine, path.beams, "illumination");
    for (const entry of inLine) {
      const rank = rankOf.get(entry.order)!;
      const lane = laneOf.get(entry.id)!;
      if (from === "axis") place(entry, [-ARM_STEP * rank, height, lane], "x", 1);
      else if (from === "side") place(entry, [-ARM_STEP * (rank + 0.1), STAGE_Y, lane], "x", 1);
      else place(entry, [lane, STAGE_Y + ABOVE_STEP * rank, 0], "y", -1);
    }
    placeTurned(turned, "illumination", from === "above");
    const reached = [...turned.values()].map(({ step }) => (step + TURNED_GAP) * ARM_STEP);
    return { steps: rankOf.size, widest: Math.max(0, ...[...laneOf.values()].map(Math.abs), ...reached) };
  };
  const joining = Map.groupBy(
    illumination.filter((entry) => !direct.has(entry.id)),
    (entry) => joinsAt(entry.id),
  );
  const arms = [
    placeArm(illumination.filter((entry) => direct.has(entry.id)), aside ? "side" : "above"),
    ...[...joining].map(([height, entries]) => placeArm(entries, "axis", height)),
  ];

  // A mirror or splitter recorded first on the way out is what turns the light
  // to the side: it stands at the corner, and nothing is made up there.
  const nearest = Math.min(...detection.map((entry) => entry.order));
  const first = detection.filter((entry) => entry.order === nearest);
  const turn = first.length === 1 && FOLDING.has(first[0].kind) ? first[0] : null;
  if (turn) place(turn, [0, exitY, 0], "x", 1);
  const outTurned = turnedOff(detection, path.beams, "detection", -1);
  const onward = detection.filter((entry) => entry !== turn && !outTurned.has(entry.id));
  // Clear of the corner, where something stands there.
  const start = turn ? ARM_STEP * 0.3 : 0;
  const outRank = ranks(onward);
  const outLane = laneOffsets(onward, path.beams, "detection");
  for (const entry of onward) {
    place(entry, [start + ARM_STEP * outRank.get(entry.order)!, exitY, outLane.get(entry.id)!], "x", 1);
  }
  placeTurned(outTurned, "detection");

  // A branch around the sample stands off to the side of the arm it left: over
  // to where it comes back, or on until it ends.
  const widest = Math.max(...arms.map((arm) => arm.widest));
  const branches = [...new Set(side.map((entry) => entry.leaves!))];
  branches.forEach((leaves, index) => {
    const left = positions.get(leaves)!;
    const chain = side.filter((entry) => entry.leaves === leaves).sort((a, b) => a.order - b.order);
    const members = new Set(chain.map((entry) => entry.id));
    const back = path.beams.find((beam) => members.has(beam.from) && positions.has(beam.to) && beam.to !== leaves);
    const end = back && positions.get(back.to)!;
    const sign = index % 2 === 0 ? 1 : -1;
    const steps = Math.max(...chain.map((entry) => entry.order));
    for (const entry of chain) {
      const along = !end ? 0 : steps === 1 ? 0.5 : (entry.order - 1) / (steps - 1);
      const off = sign * (widest + SIDE_STEP + (end ? 0 : (entry.order - 1) * ARM_STEP) + entry.lane * LANE_STEP);
      const [x, y, z] = left.map((one, axis) => one + ((end?.[axis] ?? one) - one) * along);
      positions.set(entry.id, above ? [-off, y, z] : [x, y, off]);
    }
  });
  for (const entry of side) {
    const { axis, direction } = facing(entry, path.beams, positions);
    place(entry, positions.get(entry.id)!, axis, direction);
  }

  loose.forEach((entry, index) => {
    place(entry, [(index - (loose.length - 1) / 2) * ARM_STEP * 0.8, exitY, 1.7], "x", 1);
  });

  const beams = path.beams.map((beam): LayoutBeam => {
    // Two passes of one stretch (in and out through the objective) are drawn
    // side by side, or the second would cover the first.
    const shift = (beam.phase === "illumination" ? -1 : 1) * (path.epi ? PASS_OFFSET : 0);
    const [from, to] = [positions.get(beam.from)!, positions.get(beam.to)!];
    const goesAround = side.some(({ id }) => id === beam.from || id === beam.to);
    const points = (goesAround ? [from, to] : route(from, to)).map(
      ([x, y, z]): Vec3 => [onAxis([x, y, z]) ? x + shift : x, y, z],
    );
    return { id: beam.id, beam, phase: beam.phase, nm: beam.nm, points };
  });

  const lowest = Math.min(exitY, foldY) - 0.55;
  const ghost: GhostPart[] = [
    { id: "stage", center: [0, STAGE_Y - 0.14, 0], size: [2.4, 0.1, 1.6] },
    { id: "body", center: [0, (STAGE_Y - 0.5 + lowest) / 2, 0], size: [1.1, STAGE_Y - 0.5 - lowest, 1.1] },
    { id: "base", center: [0, lowest - 0.06, 0], size: [2.6, 0.12, 1.8] },
  ];
  if (path.epi && !recordedFold) ghost.push({ id: "cube", center: [0, foldY, 0], size: [0.5, 0.5, 0.5] });
  if (path.epi && detection.length > 0 && !turn) ghost.push({ id: "turn", center: [0, exitY, 0], size: [0.4, 0.4, 0.4] });
  if (onward.length > 0) {
    ghost.push({ id: "port", center: [(0.55 + ARM_STEP) / 2, exitY, 0], size: [ARM_STEP - 0.55, 0.34, 0.34] });
  }
  if (!aside && direct.size > 0) {
    // The arm a transmitted-light source hangs from.
    const top = STAGE_Y + ABOVE_STEP * arms[0].steps + 0.6;
    ghost.push({ id: "pillar", center: [0, (STAGE_Y + top) / 2, -0.9], size: [0.3, top - STAGE_Y, 0.3] });
  }

  return { ...joined(nodes, beams), ghost, posed: false, canBePosed: posed !== null, mmScale: null };
};

/* ─────────────────────── what an element is made of ─────────────────────── */

export type PartTone = "body" | "metal" | "glass" | "tint" | "sensor" | "slide" | "hole";

/**
 * One solid of an element, in the element's own frame: `along` is the beam
 * axis (positive towards where the light goes), the other two extents are
 * across it. Both renderers turn these into their own geometry.
 */
export type ElementPart =
  | { shape: "box"; along: number; height: number; depth: number; offset?: number; tone: PartTone }
  | { shape: "cylinder"; radius: number; radiusEnd?: number; length: number; offset?: number; tone: PartTone }
  /** A thin square at 45° to the beam: what folds it. It stands as the node's `mirror`. */
  | { shape: "plate"; size: number; tone: PartTone };

const DISC = (tone: PartTone): ElementPart[] => [{ shape: "cylinder", radius: 0.27, length: 0.07, tone }];
const STOP: ElementPart[] = [
  { shape: "cylinder", radius: 0.28, length: 0.05, tone: "body" },
  { shape: "cylinder", radius: 0.07, length: 0.07, tone: "hole" },
];

export const ELEMENT_PARTS: Record<PartKind, ElementPart[]> = {
  LASER: [
    { shape: "box", along: 0.95, height: 0.36, depth: 0.36, tone: "body" },
    { shape: "cylinder", radius: 0.09, length: 0.14, offset: 0.54, tone: "metal" },
  ],
  LAMP: [
    { shape: "box", along: 0.55, height: 0.5, depth: 0.5, tone: "body" },
    { shape: "cylinder", radius: 0.17, length: 0.2, offset: 0.37, tone: "metal" },
  ],
  OTHER_SOURCE: [
    { shape: "box", along: 0.55, height: 0.42, depth: 0.42, tone: "body" },
    { shape: "cylinder", radius: 0.12, length: 0.16, offset: 0.35, tone: "metal" },
  ],
  OBJECTIVE: [
    { shape: "cylinder", radius: 0.3, length: 0.3, offset: -0.2, tone: "metal" },
    { shape: "cylinder", radius: 0.3, radiusEnd: 0.13, length: 0.32, offset: 0.11, tone: "metal" },
    { shape: "cylinder", radius: 0.1, length: 0.04, offset: 0.29, tone: "glass" },
  ],
  LENS: [{ shape: "cylinder", radius: 0.3, length: 0.09, tone: "glass" }],
  MIRROR: [{ shape: "plate", size: 0.55, tone: "metal" }],
  BEAM_SPLITTER: [
    { shape: "box", along: 0.46, height: 0.46, depth: 0.46, tone: "glass" },
    { shape: "plate", size: 0.6, tone: "tint" },
  ],
  FILTER: DISC("tint"),
  POLARIZER: DISC("glass"),
  WAVEPLATE: DISC("glass"),
  PINHOLE: STOP,
  APERTURE: STOP,
  SHUTTER: STOP,
  PHASE_PLATE: DISC("glass"),
  // A pair of mirrors turning the beam; a grating or prism spreading it.
  SCANNER: [
    { shape: "box", along: 0.4, height: 0.4, depth: 0.4, tone: "body" },
    { shape: "plate", size: 0.5, tone: "metal" },
  ],
  MODULATOR: [{ shape: "box", along: 0.24, height: 0.46, depth: 0.46, tone: "tint" }],
  DISPERSER: [{ shape: "plate", size: 0.5, tone: "glass" }],
  // Nobody knows which of its pieces was in the beam: the wheel itself.
  CHANGER: [{ shape: "cylinder", radius: 0.42, length: 0.1, tone: "body" }],
  DETECTOR: [
    { shape: "box", along: 0.5, height: 0.44, depth: 0.44, tone: "sensor" },
    { shape: "cylinder", radius: 0.14, length: 0.1, offset: -0.3, tone: "metal" },
  ],
  CCD: [
    { shape: "box", along: 0.7, height: 0.56, depth: 0.56, tone: "sensor" },
    { shape: "cylinder", radius: 0.19, length: 0.16, offset: -0.43, tone: "metal" },
  ],
  SAMPLE: [
    { shape: "box", along: 0.05, height: 1.1, depth: 0.42, tone: "slide" },
    { shape: "cylinder", radius: 0.13, length: 0.05, offset: 0.05, tone: "tint" },
  ],
  STAGE: [
    { shape: "box", along: 0.05, height: 1.1, depth: 0.42, tone: "slide" },
    { shape: "cylinder", radius: 0.13, length: 0.05, offset: 0.05, tone: "tint" },
  ],
  OTHER: [{ shape: "box", along: 0.36, height: 0.36, depth: 0.36, tone: "body" }],
  CUSTOM: [{ shape: "box", along: 0.36, height: 0.36, depth: 0.36, tone: "body" }],
};

/** A part's centre in the stand's space. */
export const partCenter = (node: Pick<LayoutNode, "position" | "axis" | "direction">, offset = 0): Vec3 => {
  const index = node.axis === "x" ? 0 : node.axis === "y" ? 1 : 2;
  const center: Vec3 = [...node.position];
  center[index] += offset * node.direction;
  return center;
};

/** A box part's extent along x, y, z for the axis its element lies on. */
export const boxSize = (axis: Axis, along: number, height: number, depth: number): Vec3 =>
  axis === "x" ? [along, height, depth] : axis === "y" ? [height, along, depth] : [depth, height, along];
