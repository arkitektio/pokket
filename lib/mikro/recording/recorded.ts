import type {
  InstrumentEdgeKind,
  InstrumentElementKind,
  NominalBasisFragment,
  PartNominalFragment,
} from "@/lib/mikro/api/graphql";
import { convert, readQuantity } from "./units";

/**
 * What a dataset was recorded with, as reading its recording needs it: one
 * instrument, whatever goes through it, as its parts with an id each and what
 * goes between them. The recording is about those parts.
 */

export type NominalLike = Omit<Partial<PartNominalFragment>, "basis"> & {
  /** How some of these are known. */
  basis?: readonly NominalBasisFragment[] | null;
};

/** One part, and what it is sold as. */
export type PieceLike = {
  id: string;
  label?: string | null;
  kind: string;
  customKind?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  identifiers?: readonly { value: string }[] | null;
  pose?: {
    position?: { x?: number | null; y?: number | null; z?: number | null } | null;
  } | null;
  nominal?: NominalLike | null;
};

/** A part where it is listed: what is on it, or in its slots, is named by its id. */
export type InstrumentPart = PieceLike & {
  kind: `${InstrumentElementKind}`;
  holds?: readonly string[] | null;
  slots?: readonly { name: string; holds?: string | null }[] | null;
};

export type InstrumentWay = PathEdgeLike & {
  kind: `${InstrumentEdgeKind}`;
  sourcePort?: string | null;
  targetPort?: string | null;
};

export type RecordedWithLike = {
  elements: readonly InstrumentPart[];
  edges?: readonly InstrumentWay[];
};

/** A place light can go through: a stage has its sample, a changer what is in its slots. */
export type PlaceLike = PieceLike & {
  slot?: string | null;
  active?: PieceLike | null;
  holds?: PieceLike | null;
  slots?: readonly { name: string; holds?: PieceLike | null }[] | null;
};

export type PathEdgeLike = {
  source: string;
  target: string;
  roles?: readonly string[];
  photons?: number | null;
  via?: string | null;
};

export type PathLike = { elements: readonly PlaceLike[]; edges?: readonly PathEdgeLike[] };

/** Something a recording can be about, as a panel names it. */
export type RecordedPart = {
  id: string;
  name: string;
  /** It records data and does nothing else: unused where another one did. */
  listens: boolean;
};

const DETECTORS: ReadonlySet<string> = new Set(["DETECTOR", "CAMERA"]);

/** What a part is called. An MR scanner's gradients are coils, which their name alone does not say. */
export const partName = ({ id, label, kind }: Pick<PieceLike, "id" | "label" | "kind">): string =>
  label || (kind === "GRADIENT" ? "Gradient coils" : id);
const SOURCES: ReadonlySet<string> = new Set(["LASER", "LAMP"]);
export const isSource = ({ kind }: { kind: string }): boolean => SOURCES.has(kind);

/** A source by its name and its light, as an engine calls every line of it the same: "LED 390 nm". */
export const sourceName = (name: string, nm: number | null, unit = " nm"): string =>
  nm === null || [Math.floor(nm), Math.round(nm)].some((one) => name.includes(String(one)))
    ? name
    : `${name} ${Math.round(nm)}${unit}`;

const nanometres = (said: string | null | undefined): number | null => {
  const quantity = said ? readQuantity(said) : null;
  return quantity && convert(quantity.number, quantity.unit, "nanometer");
};

/** A headstage that records leaves its pipette in use, and a coil that also transmits did that. */
const listens = ({ kind, nominal }: InstrumentPart): boolean =>
  DETECTORS.has(kind) || (kind === "COIL" && nominal?.receives !== false && nominal?.transmits !== true);

/** Every part, in the order the light or the beam met it. */
export const recordedParts = (recordedWith: RecordedWithLike | null | undefined): RecordedPart[] =>
  (recordedWith?.elements ?? []).map((one) => ({
    id: one.id,
    name: isSource(one) ? sourceName(partName(one), nanometres(one.nominal?.wavelength)) : partName(one),
    listens: listens(one),
  }));
