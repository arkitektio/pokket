import { fitFrame, type Face, type Frame, type Point } from "./iso";

/**
 * The scene every hardware schematic is drawn from, as orkestrator-next's
 * `IsoSchematic.tsx` declares it: solids in the ink colour, context in faint
 * outline, energy (light, RF, X-rays) as a coloured line, short labels, and a
 * detail card per recorded part. Pure, so the scenes test without a renderer;
 * the phone's renderer is `IsoSchematic.tsx` beside this.
 */

/**
 * Energy that has no colour of its own (RF, X-rays, a field): the brand's.
 * Scenes are pure, so they name it and the renderer resolves the name against
 * the theme (orkestrator's `var(--chart-3)`).
 */
export const ENERGY = "energy";

/** A warm tint (a heated bath): orkestrator's `var(--chart-1)`, resolved the same way. */
export const WARM = "warm";

/** A specimen in a column: orkestrator's `var(--chart-2)`, resolved the same way. */
export const COOL = "cool";

export type SchematicDetail = { label: string; value: string };

export type SchematicHover = {
  title: string;
  kind?: string;
  details: SchematicDetail[];
};

/**
 * One painted thing, back to front in scene order.
 *  - `ghost`: context nobody recorded (a stand, a housing, a table): faint.
 *  - `solid`: a recorded part, shaded per face.
 *  - `tint`: a recorded part in `color` (a bath, a sample).
 *  - `hole`: an opening, dark.
 */
export type SchematicSolid = {
  type: "solid";
  id: string;
  faces: Face[];
  style: "ghost" | "solid" | "shell" | "tint" | "hole";
  color?: string;
  /** Overrides the style's fill (a large, see-through tint). */
  fillOpacity?: number;
  /** Hover group: lights up with its hotspot. */
  part?: string;
  /** Key into `IsoScene.clips`: drawn only inside that outline (what is seen through a bore). */
  clip?: string;
};

export type SchematicLine = {
  type: "line";
  id: string;
  points: Point[];
  color?: string;
  width?: number;
  opacity?: number;
  dashed?: boolean;
  /** A soft wide halo under the line, as a beam has. */
  glow?: boolean;
  closed?: boolean;
  /** Arrowhead at the last point. */
  arrow?: boolean;
  /** Filled (a fan of X-rays) rather than stroked only. */
  fill?: string;
  fillOpacity?: number;
  part?: string;
  clip?: string;
};

export type SchematicShape = SchematicSolid | SchematicLine;

export type SchematicLabel = {
  id: string;
  at: Point;
  text: string;
  place: "below" | "above" | "right" | "left";
  part?: string;
  /** Drawn in the energy colour: the label of a field or a beam. */
  energy?: boolean;
};

export type SchematicHotspot = { part: string; at: Point; hover: SchematicHover };

export type IsoScene = {
  shapes: SchematicShape[];
  labels: SchematicLabel[];
  hotspots: SchematicHotspot[];
  /** Named outlines shapes can be clipped to (an opening seen into). */
  clips?: Record<string, Point[]>;
  /** What a screen reader hears. */
  aria: string;
};

const PADDING = 0.35;

/** How far a label stands off what it names. */
export const LABEL_OFFSET: Record<SchematicLabel["place"], Point> = {
  below: [0, 0.28],
  above: [0, -0.22],
  right: [0.25, 0],
  left: [-0.25, 0],
};

/** The scene's extent and that of its labels, padded to an allowed shape rather than letterboxed. */
export const frameOf = (scene: IsoScene, minAspect = 1.35, maxAspect = 2.6): Frame =>
  fitFrame(
    [
      ...scene.shapes.flatMap((shape) => (shape.type === "solid" ? shape.faces.flatMap((face) => face.points) : shape.points)),
      ...scene.labels.map((label) => label.at),
    ],
    scene.labels.map(({ at, place, text }) => ({
      at: [at[0] + LABEL_OFFSET[place][0], at[1] + LABEL_OFFSET[place][1]],
      text,
      side: place === "left" || place === "right" ? place : "middle",
    })),
    { minAspect, maxAspect, padding: PADDING },
  );
