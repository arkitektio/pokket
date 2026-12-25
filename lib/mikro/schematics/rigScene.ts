import { ENERGY, WARM, type IsoScene, type SchematicDetail, type SchematicShape, type SchematicLabel, type SchematicHotspot } from "./scene";
import type { InspectSection } from "./inspection";
import { add, boxFaces, normalize, project, ring, scale, sphereOutline, tubeFaces, type Vec3 } from "./iso";
import { celsius, shown } from "./quantity";

/**
 * A patch-clamp rig as the recording it describes: the chamber in faint
 * outline, the cell on its floor, the pipette coming down onto it from the
 * headstage. What the amplifier recorded hangs where it was measured — the
 * holding level and clamp mode at the headstage, the series (access)
 * resistance at the pipette tip, the membrane capacitance at the cell, the
 * temperature in the bath.
 *
 * Structural, so mikro's anchor spoke and elektro's channel card both draw it.
 *
 * Of several pipettes the one that recorded this is on the left, and the others
 * stand around it, each on a cell of its own: which cell a pipette was on is
 * not recorded.
 */
export type RigCellLike = {
  /** What its pipette is called. */
  name?: string | null;
  mode?: string | null;
  holdingPotential?: string | null;
  holdingCurrent?: string | null;
  seriesResistance?: string | null;
  membraneCapacitance?: string | null;
};

export type RigStateLike = RigCellLike & {
  temperature?: string | null;
  /** The cells that were patched too, while this one was recorded. */
  others?: readonly RigCellLike[];
};

export const CLAMP_MODE: Record<string, { name: string; short: string }> = {
  VOLTAGE_CLAMP: { name: "voltage clamp", short: "VC" },
  CURRENT_CLAMP: { name: "current clamp", short: "CC" },
  ZERO_CURRENT: { name: "I = 0", short: "I=0" },
};

/** The level the amplifier held, by mode: V under voltage clamp, I under current clamp. */
export const holdingOf = (state: RigCellLike): string | null => {
  if (state.mode === "VOLTAGE_CLAMP") return shown(state.holdingPotential);
  if (state.mode === "CURRENT_CLAMP") return shown(state.holdingCurrent);
  if (state.mode === "ZERO_CURRENT") return null;
  return shown(state.holdingPotential) ?? shown(state.holdingCurrent);
};

const DISH_RADIUS = 2.2;
const DISH_FLOOR = -0.2;
const CELL_RADIUS = 0.42;
const CELL: Vec3 = [0.15, DISH_FLOOR + 0.05 + CELL_RADIUS, 0.25];
/** Where a cell sits, and which way its pipette goes back from it towards the headstage. */
type Place = { cell: Vec3; back: Vec3; touches: Vec3 };
/** Up, to the left, away. */
const ALONE: Place = {
  cell: CELL,
  back: normalize([-1, 0.78, -0.38]),
  touches: normalize([-0.62, 0.62, -0.2]),
};
/** Left and right mirror each other on paper; then in front, and behind. */
const TOGETHER: readonly Place[] = [
  { ...ALONE, cell: add(CELL, [-0.65, 0, 0.45]) },
  { cell: add(CELL, [0.45, 0, -0.65]), back: normalize([-0.38, 0.78, -1]), touches: normalize([-0.2, 0.62, -0.62]) },
  { cell: add(CELL, [0.95, 0, 0.85]), back: normalize([1.1, 0.78, -0.1]), touches: normalize([0.62, 0.62, -0.1]) },
  { cell: add(CELL, [-0.95, 0, -0.95]), back: normalize([-0.5, 1.1, -0.5]), touches: normalize([-0.1, 0.8, -0.1]) },
];

const details = (rows: [string, string | null][]): SchematicDetail[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

export const buildRigScene = (state: RigStateLike): IsoScene => {
  const others = state.others ?? [];
  const cells = [state, ...others.slice(0, TOGETHER.length - 1)];
  const temp = celsius(state.temperature);

  const shapes: SchematicShape[] = [];
  const labels: SchematicLabel[] = [];
  const hotspots: SchematicHotspot[] = [];
  const said: string[] = [];

  // --- The chamber: context, unless a temperature makes the bath a fact.
  const dish = tubeFaces([0, DISH_FLOOR - 0.2, 0], [0, DISH_FLOOR + 0.25, 0], DISH_RADIUS, DISH_RADIUS);
  shapes.push({ type: "solid", id: "dish", faces: [dish.side, dish.cap], style: "ghost" });
  const surface = ring([0, DISH_FLOOR + 0.18, 0], [0, 1, 0], DISH_RADIUS - 0.12);
  shapes.push({
    type: "solid",
    id: "bath",
    part: temp ? "bath" : undefined,
    faces: [{ shade: "flat", points: surface }],
    style: temp ? "tint" : "ghost",
    color: temp ? WARM : undefined,
    fillOpacity: temp ? 0.14 : undefined,
  });
  // The bath ground: a pellet at the rim.
  shapes.push({ type: "solid", id: "ground", faces: boxFaces([-1.45, DISH_FLOOR + 0.3, 1.0], [0.16, 0.5, 0.16]), style: "ghost" });

  cells.forEach((cell, index) => {
    const several = cells.length > 1;
    const { cell: center, back: away, touches } = several ? TOGETHER[index] : ALONE;
    const suffix = index === 0 ? "" : `-${index + 1}`;
    const part = { cell: `cell${suffix}`, pipette: `pipette${suffix}`, headstage: `headstage${suffix}` };
    const mode = cell.mode ? CLAMP_MODE[cell.mode] : undefined;
    const holding = holdingOf(cell);
    const rs = shown(cell.seriesResistance);
    const cm = shown(cell.membraneCapacitance);

    // --- The cell, on the floor.
    shapes.push({
      type: "solid",
      id: part.cell,
      part: part.cell,
      faces: [{ shade: "top", points: sphereOutline(center, CELL_RADIUS) }],
      style: "solid",
    });

    // --- The pipette: a long shank, a short taper onto the membrane.
    const tip = add(center, scale(touches, CELL_RADIUS * 0.98));
    const shoulder = add(tip, scale(away, 0.9));
    const back = add(tip, scale(away, 3.1));
    const taper = tubeFaces(tip, shoulder, 0.025, 0.11);
    const shank = tubeFaces(shoulder, back, 0.11, 0.15);
    shapes.push({ type: "solid", id: `shank${suffix}`, part: part.pipette, faces: [shank.side, shank.cap], style: "solid" });
    shapes.push({ type: "solid", id: `taper${suffix}`, part: part.pipette, faces: [taper.side], style: "solid" });
    // The chlorided silver wire inside, stopping short of the taper.
    shapes.push({
      type: "line",
      id: `wire${suffix}`,
      part: part.pipette,
      points: [add(back, scale(away, 0.1)), add(tip, scale(away, 1.25))].map(project),
      width: 0.9,
      opacity: 0.8,
    });

    // --- The headstage, where the amplifier holds its level.
    const headCenter = add(back, scale(away, 0.5));
    shapes.push({
      type: "solid",
      id: part.headstage,
      part: part.headstage,
      faces: boxFaces(headCenter, [0.95, 0.5, 0.55]),
      style: mode || holding ? "solid" : "ghost",
    });
    // Under clamp, the command reaches the cell: the pipette carries it. The
    // one that recorded this is the bright one.
    if (mode && cell.mode !== "ZERO_CURRENT") {
      shapes.push({
        type: "line",
        id: `command${suffix}`,
        part: part.headstage,
        points: [add(back, scale(away, 0.05)), add(tip, scale(away, 0.06))].map(project),
        color: ENERGY,
        width: index === 0 ? 1.2 : 0.8,
        opacity: index === 0 ? undefined : 0.55,
        glow: index === 0,
      });
    }

    // --- Labels where each value was measured.
    if (several && cell.name) {
      labels.push({ id: `name${suffix}`, part: part.headstage, at: project(add(headCenter, [0, 0.42, 0])), place: "above", text: cell.name });
    }
    if (mode || holding) {
      labels.push({
        id: `holding${suffix}`,
        part: part.headstage,
        // Beside the headstage, on the open side away from the pipette.
        at: project(add(headCenter, [0.55, 0.1, 0])),
        place: "right",
        text: [mode?.short, holding].filter(Boolean).join(" · "),
      });
    }
    if (rs) {
      labels.push({ id: `rs${suffix}`, part: part.pipette, at: project(add(shoulder, [0.12, 0.05, 0])), place: "right", text: `Rs ${rs}` });
    }
    if (cm) {
      labels.push({ id: `cm${suffix}`, part: part.cell, at: project(add(center, [CELL_RADIUS * 0.95, 0, 0])), place: "right", text: `Cm ${cm}` });
    }

    // --- Hover cards.
    hotspots.push({
      part: part.headstage,
      at: project(headCenter),
      hover: {
        title: several && cell.name ? cell.name : "Amplifier",
        kind: mode?.name,
        details: details([
          ["mode", mode?.name ?? null],
          ["holding V", shown(cell.holdingPotential)],
          ["holding I", shown(cell.holdingCurrent)],
        ]),
      },
    });
    if (rs) {
      hotspots.push({
        part: part.pipette,
        at: project(add(tip, scale(away, 0.55))),
        hover: { title: "Pipette", kind: "access", details: details([["series resistance", rs]]) },
      });
    }
    hotspots.push({
      part: part.cell,
      at: project(center),
      hover: { title: "Cell", kind: index === 0 ? "whole-cell" : "patched too", details: details([["membrane capacitance", cm]]) },
    });
    said.push(
      ...[several && cell.name, mode?.name, holding && `holding ${holding}`, rs && `Rs ${rs}`, cm && `Cm ${cm}`].flatMap(
        (one) => one || [],
      ),
    );
  });

  if (others.length >= TOGETHER.length) {
    labels.push({
      id: "more",
      at: project([-DISH_RADIUS * 0.72, DISH_FLOOR + 0.25, DISH_RADIUS * 0.72]),
      place: "left",
      text: `and ${others.length - TOGETHER.length + 1} more`,
    });
  }
  if (temp) {
    labels.push({ id: "temp", part: "bath", at: project([DISH_RADIUS * 0.72, DISH_FLOOR + 0.25, DISH_RADIUS * 0.72]), place: "below", text: temp });
  }

  if (temp) {
    hotspots.push({
      part: "bath",
      at: project([DISH_RADIUS * 0.6, DISH_FLOOR + 0.18, DISH_RADIUS * 0.45]),
      hover: { title: "Bath", details: details([["temperature", temp]]) },
    });
  }

  const aria = ["Patch-clamp rig", ...said, ...(temp ? [`bath ${temp}`] : [])].join(", ");

  return { shapes, labels, hotspots, aria };
};

/** Every field of the record, by the part it belongs to (`SchematicInspector`). */
export const inspectRig = (state: RigStateLike): InspectSection[] => {
  const mode = state.mode ? CLAMP_MODE[state.mode] : undefined;
  const temp = celsius(state.temperature);
  return [
    {
      id: "amplifier",
      part: "headstage",
      title: state.name && state.others?.length ? `Amplifier of ${state.name}` : "Amplifier",
      kind: "headstage",
      rows: [
        { label: "clamp mode", value: mode?.name ?? state.mode ?? null },
        { label: "holding potential", value: shown(state.holdingPotential) },
        { label: "holding current", value: shown(state.holdingCurrent) },
      ],
    },
    { id: "pipette", part: "pipette", title: "Pipette", kind: "access", rows: [{ label: "series resistance", value: shown(state.seriesResistance) }] },
    { id: "cell", part: "cell", title: "Cell", kind: "whole-cell", rows: [{ label: "membrane capacitance", value: shown(state.membraneCapacitance) }] },
    ...(state.others ?? []).map((cell, index) => ({
      id: `other-${index}`,
      part: `headstage-${index + 2}`,
      title: cell.name || `Cell ${index + 2}`,
      kind: "patched too",
      rows: [
        { label: "clamp mode", value: (cell.mode && CLAMP_MODE[cell.mode]?.name) ?? cell.mode ?? null },
        { label: "holding potential", value: shown(cell.holdingPotential) },
        { label: "holding current", value: shown(cell.holdingCurrent) },
        { label: "series resistance", value: shown(cell.seriesResistance) },
        { label: "membrane capacitance", value: shown(cell.membraneCapacitance) },
      ],
    })),
    {
      id: "bath",
      part: "bath",
      title: "Bath",
      rows: [{ label: "temperature", value: temp && state.temperature && temp !== shown(state.temperature) ? `${temp} (${shown(state.temperature)})` : temp }],
    },
  ];
};
