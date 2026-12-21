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
 */
export type RigStateLike = {
  mode?: string | null;
  holdingPotential?: string | null;
  holdingCurrent?: string | null;
  seriesResistance?: string | null;
  membraneCapacitance?: string | null;
  temperature?: string | null;
};

export const CLAMP_MODE: Record<string, { name: string; short: string }> = {
  VOLTAGE_CLAMP: { name: "voltage clamp", short: "VC" },
  CURRENT_CLAMP: { name: "current clamp", short: "CC" },
  ZERO_CURRENT: { name: "I = 0", short: "I=0" },
};

/** The level the amplifier held, by mode: V under voltage clamp, I under current clamp. */
export const holdingOf = (state: RigStateLike): string | null => {
  if (state.mode === "VOLTAGE_CLAMP") return shown(state.holdingPotential);
  if (state.mode === "CURRENT_CLAMP") return shown(state.holdingCurrent);
  if (state.mode === "ZERO_CURRENT") return null;
  return shown(state.holdingPotential) ?? shown(state.holdingCurrent);
};

const DISH_RADIUS = 2.2;
const DISH_FLOOR = -0.2;
const CELL_RADIUS = 0.42;
const CELL: Vec3 = [0.15, DISH_FLOOR + 0.05 + CELL_RADIUS, 0.25];
/** From the tip back towards the headstage: up, to the left, away. */
const PIPETTE_DIR = normalize([-1, 0.78, -0.38]);
const TIP_ON_CELL = normalize([-0.62, 0.62, -0.2]);

const details = (rows: [string, string | null][]): SchematicDetail[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

export const buildRigScene = (state: RigStateLike): IsoScene => {
  const mode = state.mode ? CLAMP_MODE[state.mode] : undefined;
  const holding = holdingOf(state);
  const rs = shown(state.seriesResistance);
  const cm = shown(state.membraneCapacitance);
  const temp = celsius(state.temperature);

  const shapes: SchematicShape[] = [];
  const labels: SchematicLabel[] = [];
  const hotspots: SchematicHotspot[] = [];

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

  // --- The cell, on the floor.
  shapes.push({
    type: "solid",
    id: "cell",
    part: "cell",
    faces: [{ shade: "top", points: sphereOutline(CELL, CELL_RADIUS) }],
    style: "solid",
  });

  // --- The pipette: a long shank, a short taper onto the membrane.
  const tip = add(CELL, scale(TIP_ON_CELL, CELL_RADIUS * 0.98));
  const shoulder = add(tip, scale(PIPETTE_DIR, 0.9));
  const back = add(tip, scale(PIPETTE_DIR, 3.1));
  const taper = tubeFaces(tip, shoulder, 0.025, 0.11);
  const shank = tubeFaces(shoulder, back, 0.11, 0.15);
  shapes.push({ type: "solid", id: "shank", part: "pipette", faces: [shank.side, shank.cap], style: "solid" });
  shapes.push({ type: "solid", id: "taper", part: "pipette", faces: [taper.side], style: "solid" });
  // The chlorided silver wire inside, stopping short of the taper.
  shapes.push({
    type: "line",
    id: "wire",
    part: "pipette",
    points: [add(back, scale(PIPETTE_DIR, 0.1)), add(tip, scale(PIPETTE_DIR, 1.25))].map(project),
    width: 0.9,
    opacity: 0.8,
  });

  // --- The headstage, where the amplifier holds its level.
  const headCenter = add(back, scale(PIPETTE_DIR, 0.5));
  shapes.push({
    type: "solid",
    id: "headstage",
    part: "headstage",
    faces: boxFaces(headCenter, [0.95, 0.5, 0.55]),
    style: mode || holding ? "solid" : "ghost",
  });
  // Under clamp, the command reaches the cell: the pipette carries it.
  if (mode && state.mode !== "ZERO_CURRENT") {
    shapes.push({
      type: "line",
      id: "command",
      part: "headstage",
      points: [add(back, scale(PIPETTE_DIR, 0.05)), add(tip, scale(PIPETTE_DIR, 0.06))].map(project),
      color: ENERGY,
      width: 1.2,
      glow: true,
    });
  }

  // --- Labels where each value was measured.
  if (mode || holding) {
    labels.push({
      id: "holding",
      part: "headstage",
      // Beside the headstage, on the open side away from the pipette.
      at: project(add(headCenter, [0.55, 0.1, 0])),
      place: "right",
      text: [mode?.short, holding].filter(Boolean).join(" · "),
    });
  }
  if (rs) {
    labels.push({ id: "rs", part: "pipette", at: project(add(shoulder, [0.12, 0.05, 0])), place: "right", text: `Rs ${rs}` });
  }
  if (cm) {
    labels.push({ id: "cm", part: "cell", at: project(add(CELL, [CELL_RADIUS * 0.95, 0, 0])), place: "right", text: `Cm ${cm}` });
  }
  if (temp) {
    labels.push({ id: "temp", part: "bath", at: project([DISH_RADIUS * 0.72, DISH_FLOOR + 0.25, DISH_RADIUS * 0.72]), place: "below", text: temp });
  }

  // --- Hover cards.
  hotspots.push({
    part: "headstage",
    at: project(headCenter),
    hover: {
      title: "Amplifier",
      kind: mode?.name,
      details: details([
        ["mode", mode?.name ?? null],
        ["holding V", shown(state.holdingPotential)],
        ["holding I", shown(state.holdingCurrent)],
      ]),
    },
  });
  if (rs) {
    hotspots.push({
      part: "pipette",
      at: project(add(tip, scale(PIPETTE_DIR, 0.55))),
      hover: { title: "Pipette", kind: "access", details: details([["series resistance", rs]]) },
    });
  }
  hotspots.push({
    part: "cell",
    at: project(CELL),
    hover: { title: "Cell", kind: "whole-cell", details: details([["membrane capacitance", cm]]) },
  });
  if (temp) {
    hotspots.push({
      part: "bath",
      at: project([DISH_RADIUS * 0.6, DISH_FLOOR + 0.18, DISH_RADIUS * 0.45]),
      hover: { title: "Bath", details: details([["temperature", temp]]) },
    });
  }

  const aria = [
    "Patch-clamp rig",
    mode?.name,
    holding && `holding ${holding}`,
    rs && `Rs ${rs}`,
    cm && `Cm ${cm}`,
    temp && `bath ${temp}`,
  ]
    .filter(Boolean)
    .join(", ");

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
      title: "Amplifier",
      kind: "headstage",
      rows: [
        { label: "clamp mode", value: mode?.name ?? state.mode ?? null },
        { label: "holding potential", value: shown(state.holdingPotential) },
        { label: "holding current", value: shown(state.holdingCurrent) },
      ],
    },
    { id: "pipette", part: "pipette", title: "Pipette", kind: "access", rows: [{ label: "series resistance", value: shown(state.seriesResistance) }] },
    { id: "cell", part: "cell", title: "Cell", kind: "whole-cell", rows: [{ label: "membrane capacitance", value: shown(state.membraneCapacitance) }] },
    {
      id: "bath",
      part: "bath",
      title: "Bath",
      rows: [{ label: "temperature", value: temp && state.temperature && temp !== shown(state.temperature) ? `${temp} (${shown(state.temperature)})` : temp }],
    },
  ];
};
