import { ENERGY, type IsoScene, type SchematicDetail, type SchematicHotspot, type SchematicLabel, type SchematicShape } from "./scene";
import { boxFaces, project, ring, tubeFaces } from "./iso";
import { angleText, plain, shown } from "./quantity";
import type { InspectSection } from "./inspection";

/**
 * An MR scanner as the acquisition it describes: the magnet with its bore,
 * the table sliding in, the static field B0 running down the bore, and at
 * the isocenter what was excited — one slice (2D encoding) or a slab (3D).
 * The timing lives beside it, in the sequence diagram (`mrSequence.ts`).
 */
export type MrStepLike = {
  id: string;
  kind: "PREPARE" | "EXCITE" | "REFOCUS" | "DIFFUSE" | "READ" | "SPOIL";
  /** Nobody stated it: it follows from what kind of sequence this is. Drawn faint. */
  inferred?: boolean | null;
  /** What a PREPARE was for. */
  preparation?: string | null;
  /** From the excitation; before it is negative. */
  at?: string | null;
  flipAngle?: string | null;
  bValue?: string | null;
  echoTrainLength?: number | null;
  spoiling?: string | null;
};

export type MrStateLike = {
  /** What was played, in order. Null: worked out from the times and the families. */
  steps?: readonly MrStepLike[] | null;
  fieldStrength?: string | null;
  imagingFrequency?: string | null;
  sequence?: readonly string[] | null;
  sequenceName?: string | null;
  contrastAgent?: string | null;
  acquisition?: string | null;
  repetitionTime?: string | null;
  echoTime?: string | null;
  inversionTime?: string | null;
  flipAngle?: string | null;
  phaseEncoding?: { axis: string; reversed: boolean } | null;
  sliceEncoding?: { axis: string; reversed: boolean } | null;
  totalReadoutTime?: string | null;
  inPlaneAcceleration?: number | null;
  multibandFactor?: number | null;
  diffusion?: { bValue: string; direction?: readonly number[] | null } | null;
};

export const MR_SEQUENCE: Record<string, { name: string; short: string }> = {
  SPIN_ECHO: { name: "spin echo", short: "SE" },
  INVERSION_RECOVERY: { name: "inversion recovery", short: "IR" },
  GRADIENT_RECALLED: { name: "gradient echo", short: "GR" },
  ECHO_PLANAR: { name: "echo planar", short: "EP" },
  RESEARCH: { name: "research", short: "RM" },
};

/** "y" or "y−" (traversed against index order). */
export const encodingText = (encoding: MrStateLike["phaseEncoding"]): string | null =>
  encoding ? `${encoding.axis}${encoding.reversed ? "−" : "+"}` : null;

const OUTER = 2.0;
const BORE = 1.15;
const HALF_LENGTH = 1.7;
const TABLE_Y = -0.78;

const details = (rows: [string, string | null][]): SchematicDetail[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

export const buildMrScene = (state: MrStateLike): IsoScene => {
  const b0 = shown(state.fieldStrength);
  const frequency = shown(state.imagingFrequency);
  const encoding =
    state.acquisition === "TWO_D" ? "2D" : state.acquisition === "THREE_D" ? "3D" : null;
  const multiband = state.multibandFactor && state.multibandFactor > 1 ? state.multibandFactor : null;

  const shapes: SchematicShape[] = [];
  const labels: SchematicLabel[] = [];
  const hotspots: SchematicHotspot[] = [];

  // --- The magnet: its housing, the bore's dark inside. Everything inside
  //     the bore is seen only through its opening (`clips.bore`).
  const magnet = tubeFaces([0, 0, -HALF_LENGTH], [0, 0, HALF_LENGTH], OUTER, OUTER, BORE);
  const opening = ring([0, 0, HALF_LENGTH], [0, 0, 1], BORE);
  const magnetStyle = b0 || frequency ? "shell" : "ghost";
  shapes.push({ type: "solid", id: "magnet-side", part: "magnet", faces: [magnet.side], style: magnetStyle });
  shapes.push({ type: "solid", id: "bore", part: "magnet", faces: [{ shade: "flat", points: opening }], style: "hole" });
  shapes.push({ type: "solid", id: "bore-far", part: "magnet", faces: [{ shade: "flat", points: magnet.farCap }], style: "ghost", clip: "bore" });
  shapes.push({ type: "solid", id: "table-in", faces: boxFaces([0, TABLE_Y, 0], [0.95, 0.1, 2 * HALF_LENGTH]), style: "ghost", clip: "bore" });

  // --- The magnet's face, the bore cut out, then the table sliding in.
  shapes.push({ type: "solid", id: "magnet-face", part: "magnet", faces: [magnet.cap], style: magnetStyle });
  shapes.push({ type: "solid", id: "table-near", faces: boxFaces([0, TABLE_Y, HALF_LENGTH + 1.2], [0.95, 0.1, 2.4]), style: "ghost" });

  // --- What was excited, at the isocenter: a slice, or a slab, or (with
  //     simultaneous multi-slice) several slices at once. No real line of
  //     sight reaches the isocenter of a long bore from this angle, so it is
  //     drawn as a cutaway, over the translucent housing.
  if (encoding) {
    if (encoding === "2D") {
      const count = multiband ? Math.min(multiband, 4) : 1;
      const offsets = Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * 0.32);
      offsets.forEach((dz, index) =>
        shapes.push({
          type: "solid",
          id: `slice-${index}`,
          part: "volume",
          faces: [boxFaces([0, 0.05, dz], [1.0, 1.0, 0.02])[0]],
          style: "tint",
          color: ENERGY,
        }),
      );
    } else {
      shapes.push({ type: "solid", id: "slab", part: "volume", faces: boxFaces([0, 0.05, 0], [0.95, 0.8, 0.7]), style: "tint", color: ENERGY });
    }
  }

  // --- B0: along the bore, drawn over the housing as a field arrow.
  const fieldY = OUTER + 0.45;
  if (b0) {
    shapes.push({
      type: "line",
      id: "b0",
      part: "field",
      points: [project([0, fieldY, -HALF_LENGTH * 0.8]), project([0, fieldY, HALF_LENGTH * 0.9])],
      color: ENERGY,
      width: 1.4,
      glow: true,
      arrow: true,
    });
    labels.push({
      id: "b0",
      part: "field",
      // Above the arrow's tail: the arrow slopes up to it, so text over its
      // middle would cross it.
      at: project([0, fieldY + 0.3, -HALF_LENGTH * 0.8]),
      place: "above",
      energy: true,
      text: [`B₀ ${b0}`, frequency].filter(Boolean).join(" · "),
    });
  } else if (frequency) {
    labels.push({ id: "frequency", part: "magnet", at: project([0, OUTER + 0.2, 0]), place: "above", text: frequency });
  }
  if (encoding) {
    labels.push({
      id: "volume",
      part: "volume",
      at: project([0, -OUTER, HALF_LENGTH]),
      place: "below",
      text: [encoding === "2D" ? "2D slices" : "3D volume", multiband ? `MB ${multiband}` : null].filter(Boolean).join(" · "),
    });
  }

  // --- Hover cards.
  hotspots.push({
    part: "magnet",
    at: project([OUTER * 0.7, OUTER * 0.5, 0]),
    hover: { title: "Magnet", details: details([["field B₀", b0], ["frequency", frequency]]) },
  });
  if (encoding || state.phaseEncoding || state.sliceEncoding) {
    hotspots.push({
      part: "volume",
      at: project([0, 0.05, 0.3]),
      hover: {
        title: "Encoding",
        kind: encoding ?? undefined,
        details: details([
          ["acquisition", encoding],
          ["phase encoding", encodingText(state.phaseEncoding)],
          ["slice encoding", encodingText(state.sliceEncoding)],
          ["readout", shown(state.totalReadoutTime)],
          ["in-plane accel.", plain(state.inPlaneAcceleration)],
          ["multiband", multiband ? String(multiband) : null],
        ]),
      },
    });
  }

  const families = (state.sequence ?? []).map((family) => MR_SEQUENCE[family]?.short ?? family);
  const aria = ["MR scanner", b0 && `B0 ${b0}`, encoding, state.sequenceName, families.join("/") || null]
    .filter(Boolean)
    .join(", ");

  return { shapes, labels, hotspots, aria, clips: { bore: opening } };
};

/** Every field of the record, by the part it belongs to (`SchematicInspector`). */
export const inspectMr = (state: MrStateLike): InspectSection[] => [
  {
    id: "magnet",
    part: "magnet",
    title: "Magnet",
    rows: [
      { label: "field B₀", value: shown(state.fieldStrength) },
      { label: "imaging frequency", value: shown(state.imagingFrequency) },
    ],
  },
  {
    id: "sequence",
    title: "Sequence",
    kind: state.sequenceName ?? undefined,
    rows: [
      { label: "name", value: state.sequenceName ?? null },
      {
        label: "families",
        value: (state.sequence ?? []).map((family) => MR_SEQUENCE[family]?.name ?? family).join(", ") || null,
      },
      { label: "repetition time TR", value: shown(state.repetitionTime) },
      { label: "echo time TE", value: shown(state.echoTime) },
      { label: "inversion time TI", value: shown(state.inversionTime) },
      { label: "flip angle", value: angleText(state.flipAngle) },
    ],
  },
  {
    id: "encoding",
    part: "volume",
    title: "Encoding",
    rows: [
      {
        label: "acquisition",
        value: state.acquisition === "TWO_D" ? "2D (slice by slice)" : state.acquisition === "THREE_D" ? "3D (volume)" : (state.acquisition ?? null),
      },
      { label: "contrast agent", value: state.contrastAgent ?? null },
      { label: "phase encoding", value: encodingText(state.phaseEncoding) },
      { label: "slice encoding", value: encodingText(state.sliceEncoding) },
      { label: "total readout", value: shown(state.totalReadoutTime) },
      { label: "in-plane acceleration", value: plain(state.inPlaneAcceleration) },
      { label: "multiband factor", value: state.multibandFactor != null ? String(state.multibandFactor) : null },
    ],
  },
  {
    id: "diffusion",
    title: "Diffusion",
    rows: [
      { label: "b-value", value: shown(state.diffusion?.bValue) },
      {
        label: "direction",
        value: state.diffusion?.direction?.length ? state.diffusion.direction.map((component) => component.toFixed(3)).join(", ") : null,
      },
    ],
  },
];
