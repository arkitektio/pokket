import { machinesOf } from "./machines";
import { recordingAt, type Answer, type PositionReading, type RecordedLike } from "./recordingAt";
import { partName, sourceName, type PieceLike } from "./recorded";
import { routeAt, type RoutedElement } from "./route";
import { convert, readQuantity } from "./units";

/** The light of one channel: what lit it, and what of its light reached the detector. As orkestrator's. */

/** Open where one end is null. */
export type Band = { min: number | null; max: number | null };

export type Lit = {
  /** "561 nm laser". */
  name: string;
  /** A line, or a window of a lamp's light. */
  nm: number | null;
  bands: Band[];
  /** Two or three photons at once excite as one of half or a third of the wavelength. */
  photons: number;
};

export type ChannelLight = {
  /** Null: not known. */
  lit: Lit[] | null;
  seen: Band[] | null;
};

/** The wavelengths let through by both. */
const overlapOf = (some: readonly Band[], others: readonly Band[]): Band[] =>
  some.flatMap((one) =>
    others.flatMap((other): Band[] => {
      const min = one.min === null ? other.min : other.min === null ? one.min : Math.max(one.min, other.min);
      const max = one.max === null ? other.max : other.max === null ? one.max : Math.min(one.max, other.max);
      return min !== null && max !== null && min >= max ? [] : [{ min, max }];
    }),
  );

/** Light for something else than being seen: it empties, switches or bleaches. */
const NOT_TO_SEE: ReadonlySet<string> = new Set(["DEPLETION", "ACTIVATION", "MANIPULATION", "FOCUS", "REFERENCE"]);
const SOURCES: ReadonlySet<string> = new Set(["LASER", "LAMP"]);
const SAMPLES: ReadonlySet<string> = new Set(["SAMPLE", "STAGE"]);

type Said = PositionReading["said"];

const soldNm = (said: string | null | undefined): number | null => {
  const quantity = said ? readQuantity(said) : null;
  return quantity && convert(quantity.number, quantity.unit, "nanometer");
};
const setNm = (answer: Answer | undefined): number | null => {
  const scalar = answer?.scalar;
  return scalar && "number" in scalar ? convert(scalar.number, scalar.unit, "nanometer") : null;
};

const bandsOf = (piece: PieceLike, said: Said): Band[] | null => {
  const settings = said.get(piece.id);
  const [min, max] = [setNm(settings?.get("band_min")), setNm(settings?.get("band_max"))];
  if (min !== null || max !== null) return [{ min, max }];
  // What a beam splitter is sold as passing is one of its two ways.
  if (piece.kind === "BEAM_SPLITTER") return null;
  const sold = (piece.nominal?.bands ?? []).map((band) => ({
    min: soldNm(band.min),
    max: soldNm(band.max),
  }));
  return sold.some((band) => band.min !== null || band.max !== null) ? sold : null;
};

/** What light of these all let through. Null: none of them says. */
const through = (elements: readonly RoutedElement[], said: Said): Band[] | null => {
  const known = elements.flatMap(({ acting }) => {
    const bands = bandsOf(acting, said);
    return bands ? [bands] : [];
  });
  if (known.length === 0) return null;
  const left = known.reduce((some, others) => overlapOf(some, others));
  // They contradict each other, so nothing is known.
  return left.length > 0 ? left : null;
};

/** "561 nm laser": what it is, where its own name does not say. */
const litBy = (piece: PieceLike, nm: number | null): string => {
  const name = sourceName(partName(piece), nm);
  return /laser|led|lamp/i.test(name) ? name : `${name} ${piece.kind.toLowerCase()}`;
};

const wavelengthOf = (piece: PieceLike, said: Said): number | null =>
  setNm(said.get(piece.id)?.get("wavelength")) ?? soldNm(piece.nominal?.wavelength);

const lightAt = (dataset: RecordedLike, reading: PositionReading): ChannelLight | null => {
  const { light } = machinesOf(dataset.recordedWith);
  if (!light || !reading.readout) return null;
  const { elements, edges } = routeAt(light, reading.standings, reading.readout.part, reading.lightWasFor);
  const onward = new Map<string, string[]>();
  for (const { source, target } of edges) onward.set(source, [...(onward.get(source) ?? []), target]);

  // After the sample, on the way to the detector. A mirror passed both ways is there too, a filter of the lamp is not.
  const after = new Set<string>();
  const samples = elements.filter(({ acting }) => SAMPLES.has(acting.kind)).map(({ id }) => id);
  const queue = [...samples];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const next of onward.get(id) ?? []) {
      if (after.has(next)) continue;
      after.add(next);
      queue.push(next);
    }
  }
  const { said, standings, lightWasFor } = reading;

  const sources = elements.filter(({ acting }) => SOURCES.has(acting.kind));
  const on = sources.filter(({ acting }) => standings.get(acting.id)?.gave === true);
  // Several of which nobody said which one shone say nothing.
  const shone = on.length > 0 ? on : sources.length === 1 ? sources : [];
  const photons = Math.max(1, ...edges.filter(({ target }) => samples.includes(target)).map((edge) => edge.photons ?? 1));
  const lit = shone.flatMap(({ id, acting }): Lit[] => {
    const role = lightWasFor.get(acting.id);
    if (role && NOT_TO_SEE.has(role)) return [];
    const nm = wavelengthOf(acting, said);
    const before = elements.filter((one) => !after.has(one.id) && one.id !== id && !SOURCES.has(one.acting.kind));
    const bands = acting.kind === "LAMP" ? (through(before, said) ?? bandsOf(acting, said) ?? []) : [];
    if (nm === null && bands.length === 0) return [];
    return [{ name: litBy(acting, nm), nm: bands.length > 0 ? null : nm, bands, photons }];
  });
  return {
    lit: lit.length > 0 ? lit : null,
    seen: through(elements.filter(({ id }) => after.has(id)), said),
  };
};

/** A channel's light, from how it was recorded. Null: that does not say. */
export const channelLight = (dataset: RecordedLike | null, channel: number | null): ChannelLight | null => {
  const reads = dataset ? recordingAt(dataset, channel === null ? {} : { c: channel }) : [];
  const said = reads.flatMap((reading) => lightAt(dataset!, reading) ?? []);
  const lit = [...new Map(said.flatMap((one) => one.lit ?? []).map((one) => [one.name, one])).values()];
  const seen = said.flatMap((one) => one.seen ?? []);
  if (lit.length === 0 && seen.length === 0) return null;
  return { lit: lit.length > 0 ? lit : null, seen: seen.length > 0 ? seen : null };
};
