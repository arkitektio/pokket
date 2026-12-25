import { ClaimKind, InstrumentElementKind, type ClaimFilterInput, type RangeInput, type ReadFilterInput, type RecordedPartFilterInput } from "../api/graphql";

/**
 * How a dataset was recorded, as the "Recorded" filter builds it: rows of parts
 * and what was so of each, all of the same readout. The server reads it as
 * `ArrayDatasetFilter.read`. Pure: the pill, the URL and the sentence read this.
 */

/** One thing to ask of a part. */
export type SoughtField = {
  key: string;
  word: string;
  /** What a number is in when no unit was typed, and the others it may be typed in. None: it has no unit. */
  units?: readonly string[];
  /** One number means about so much: in the first unit, or as a share of it. */
  about?: { by: number } | { share: number };
  /** One of these, instead of a number. */
  options?: readonly (readonly [value: string, label: string])[];
  /** What was typed, as text. */
  text?: true;
  eg?: string;
  /** Around the value where the pill says it, e.g. `NA …`. */
  say?: (value: string) => string;
};

export type SoughtKind = {
  /** An `InstrumentElementKind`, READ for the readout itself, STATED for what the machine claims. */
  kind: string;
  label: string;
  fields: readonly SoughtField[];
};

export type SoughtRow = {
  kind: string;
  /** None like this was used. */
  not?: boolean;
  /** What was typed or picked, by the field's key. */
  said: Readonly<Record<string, string>>;
};

export type RecordedSought = readonly SoughtRow[];

export const READ = "READ";
export const STATED = "STATED";

const VOLTAGES = ["kV", "V"] as const;
const LENGTHS = ["nm", "um", "µm"] as const;
const wavelength: SoughtField = { key: "wavelength", word: "Wavelength", units: LENGTHS, about: { by: 5 }, eg: "561 or 550-570" };
const purposes: SoughtField = {
  key: "role",
  word: "Used for",
  options: [
    ["EXCITATION", "excitation"],
    ["DEPLETION", "depletion"],
    ["ACTIVATION", "activation"],
    ["MANIPULATION", "bleaching, uncaging"],
  ],
};
const modes: SoughtField = {
  key: "mode",
  word: "Reads out",
  options: [
    ["INTEGRATING", "a sum of light"],
    ["COUNTING", "photon counts"],
    ["CHANGES", "changes (events)"],
  ],
};

export const SOUGHT: readonly SoughtKind[] = [
  {
    kind: InstrumentElementKind.Laser,
    label: "Laser",
    fields: [wavelength, { key: "power", word: "Power", units: ["mW", "uW", "µW", "W"], eg: "> 5" }, purposes],
  },
  { kind: InstrumentElementKind.Lamp, label: "Lamp or LED", fields: [wavelength] },
  {
    kind: InstrumentElementKind.Objective,
    label: "Objective",
    fields: [
      { key: "numericalAperture", word: "Aperture", eg: "> 1.3", say: (value) => `NA ${value}` },
      { key: "magnification", word: "Magnification", eg: "63", say: (value) => `${value}×` },
      {
        key: "immersion",
        word: "Immersion",
        options: [
          ["AIR", "air"],
          ["WATER", "water"],
          ["WATER_DIPPING", "water dipping"],
          ["OIL", "oil"],
          ["GLYCEROL", "glycerol"],
        ],
      },
    ],
  },
  { kind: InstrumentElementKind.Filter, label: "Filter", fields: [{ key: "bands", word: "Lets through", units: LENGTHS, eg: "525" }] },
  { kind: InstrumentElementKind.Pinhole, label: "Pinhole", fields: [{ key: "diameter", word: "Diameter", units: ["um", "µm", "mm"], eg: "< 60" }] },
  { kind: InstrumentElementKind.Camera, label: "Camera", fields: [modes, { key: "binning", word: "Binning", eg: "2" }] },
  { kind: InstrumentElementKind.Detector, label: "Detector", fields: [modes, { key: "gain", word: "Gain", eg: "> 100" }] },
  { kind: InstrumentElementKind.Magnet, label: "MR magnet", fields: [{ key: "fieldStrength", word: "Field", units: ["T", "mT"], about: { share: 0.05 }, eg: "3" }] },
  { kind: InstrumentElementKind.Coil, label: "MR coil", fields: [{ key: "channels", word: "Channels", eg: "> 32" }] },
  { kind: InstrumentElementKind.ElectronSource, label: "Electron source", fields: [{ key: "voltage", word: "Voltage", units: VOLTAGES, eg: "300" }] },
  {
    kind: InstrumentElementKind.XrayTube,
    label: "X-ray tube",
    fields: [
      { key: "voltage", word: "Voltage", units: VOLTAGES, eg: "120" },
      { key: "current", word: "Current", units: ["mA", "A"], eg: "< 200" },
    ],
  },
  {
    kind: InstrumentElementKind.Amplifier,
    label: "Patch amplifier",
    fields: [
      {
        key: "clamp",
        word: "Held",
        options: [
          ["VOLTAGE_CLAMP", "voltage clamp"],
          ["CURRENT_CLAMP", "current clamp"],
          ["ZERO_CURRENT", "no current"],
        ],
      },
    ],
  },
  { kind: InstrumentElementKind.Electrode, label: "Electrode", fields: [{ key: "resistance", word: "Resistance", units: ["Mohm", "MΩ", "kohm"], eg: "3-6" }] },
  { kind: READ, label: "One readout", fields: [{ key: "duration", word: "Took", units: ["ms", "us", "µs", "s", "ns"], eg: "< 100" }] },
  {
    kind: STATED,
    label: "Stated by the machine",
    fields: [
      { key: ClaimKind.Sequence, word: "Sequence", text: true, eg: "gradient echo" },
      { key: ClaimKind.BValue, word: "b value", units: ["s/mm**2"], eg: "> 1000", say: (value) => `b ${value}` },
      { key: ClaimKind.FlipAngle, word: "Flip angle", units: ["deg", "°"], eg: "90" },
      { key: ClaimKind.SliceThickness, word: "Slice thickness", units: ["mm", "um", "µm", "nm"], eg: "< 1" },
      { key: ClaimKind.PinholeAiry, word: "Pinhole", eg: "1", say: (value) => `pinhole ${value} AU` },
      { key: ClaimKind.Defocus, word: "Defocus", units: ["um", "µm", "nm"], eg: "-3 to -1" },
    ],
  },
];

export const soughtKind = (kind: string) => SOUGHT.find((one) => one.kind === kind);

const NUMBER = "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)";
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** 561 as it was meant, not 561.0000001. */
const tidy = (number: number) => Number(number.toPrecision(10));

/**
 * What was typed, as a range: `561` (about that), `> 5`, `< 100 us`, `550-570`, `-3 to -1`.
 * Null when it says nothing that can be looked for.
 */
export const soughtRange = (typed: string, field: SoughtField): RangeInput | null => {
  const units = field.units ?? [];
  const unit = units.length ? `(${[...units].sort((a, b) => b.length - a.length).map(escaped).join("|")})?` : "()";
  const text = typed.trim();
  const as = (number: number, said: string | undefined) => (units.length ? `${tidy(number)} ${written(said ?? units[0])}` : tidy(number));

  const span = new RegExp(`^(${NUMBER})\\s*${unit}\\s*(?:-|–|to|\\.\\.)\\s*(${NUMBER})\\s*${unit}$`).exec(text);
  if (span) {
    const [, low, lowUnit, high, highUnit] = span;
    // "5-10 mW": the unit is said once, for both.
    const [min, max] = [as(Number(low), lowUnit || highUnit || undefined), as(Number(high), highUnit || lowUnit || undefined)];
    return Number(low) > Number(high) && (lowUnit || highUnit) === (highUnit || lowUnit) ? { min: max, max: min } : { min, max };
  }
  const one = new RegExp(`^(>=|>|≥|<=|<|≤|~|=)?\\s*(${NUMBER})\\s*${unit}$`).exec(text);
  if (!one) return null;
  const [, sign, digits, said] = one;
  const number = Number(digits);
  if (sign?.startsWith(">") || sign === "≥") return { min: as(number, said) };
  if (sign?.startsWith("<") || sign === "≤") return { max: as(number, said) };
  // One number is about that much: nobody's laser is at 561.000 nm.
  const { about = { share: 0.01 } } = field;
  const first = !said || said === units[0];
  const give = "by" in about && first ? about.by : Math.abs(number) * ("share" in about ? about.share : 0.01);
  return { min: as(number - give, said), max: as(number + give, said) };
};

/** A unit as the server's own values are written. */
const written = (unit: string) => ({ um: "µm", uW: "µW", us: "µs", "°": "deg", MΩ: "Mohm" })[unit] ?? unit;

/** Whether what is in a field can be looked for. An empty one asks nothing, and is fine. */
export const isSound = (typed: string | undefined, field: SoughtField): boolean =>
  !typed?.trim() || !!field.options || !!field.text || soughtRange(typed, field) !== null;

const fieldsSaid = (row: SoughtRow) =>
  (soughtKind(row.kind)?.fields ?? []).flatMap((field) => {
    const typed = row.said[field.key]?.trim();
    return typed && isSound(typed, field) ? [{ field, typed }] : [];
  });

/** The rows as the server's filter, or nothing where they ask nothing. */
export const readFilter = (rows: RecordedSought): ReadFilterInput | undefined => {
  const parts: RecordedPartFilterInput[] = [];
  const without: RecordedPartFilterInput[] = [];
  const stated: ClaimFilterInput[] = [];
  let duration: RangeInput | undefined;
  for (const row of rows) {
    const said = fieldsSaid(row);
    if (row.kind === READ) duration = said.length ? (soughtRange(said[0].typed, said[0].field) ?? undefined) : duration;
    else if (row.kind === STATED)
      stated.push(...said.map(({ field, typed }) => ({ kind: field.key as ClaimKind, ...(field.text ? { text: [typed] } : { number: soughtRange(typed, field) }) })));
    else {
      const asked = Object.fromEntries(said.map(({ field, typed }) => [field.key, field.options || field.text ? [typed] : soughtRange(typed, field)]));
      (row.not ? without : parts).push({ kind: row.kind as InstrumentElementKind, ...asked });
    }
  }
  if (!parts.length && !without.length && !stated.length && !duration) return undefined;
  return {
    ...(parts.length ? { parts } : {}),
    ...(without.length ? { without } : {}),
    ...(stated.length ? { stated } : {}),
    ...(duration ? { duration } : {}),
  };
};

/** `561` reads "561 nm", `> 5 W` stays as it is. */
const withUnit = (typed: string, { units }: SoughtField) => (units && /[\d.]$/.test(typed) ? `${typed} ${units[0].replace("**2", "²")}` : typed);

/** "Laser 561 nm, depletion", "no Pinhole", "readout < 100 ms": one row in words. */
export const rowWords = (row: SoughtRow): string => {
  const kind = soughtKind(row.kind);
  const said = fieldsSaid(row).map(({ field, typed }) => {
    const value = field.options ? (field.options.find(([key]) => key === typed)?.[1] ?? typed) : withUnit(typed, field);
    return field.say ? field.say(value) : value;
  });
  if (row.kind === READ) return said.length ? `readout ${said[0]}` : "";
  if (row.kind === STATED) return said.join(", ");
  return [row.not ? "no " : "", kind?.label ?? row.kind, said.length ? ` ${said.join(", ")}` : ""].join("");
};

/** What the pill says. */
export const recordedLabel = (rows: RecordedSought): string => rows.map(rowWords).filter(Boolean).join(" · ") || "Recorded with anything";

/** `LASER:wavelength=561:role=DEPLETION,!PINHOLE`: the rows in the URL. */
export const encodeRecorded = (rows: RecordedSought): string =>
  rows
    .map(({ kind, not, said }) =>
      [`${not ? "!" : ""}${kind}`, ...Object.entries(said).flatMap(([key, typed]) => (typed.trim() ? [`${key}=${encodeURIComponent(typed.trim())}`] : []))].join(":"),
    )
    .join(",");

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** The rows a URL holds; what does not parse (a hand-edited link) drops out. */
export const decodeRecorded = (text: string | null | undefined): RecordedSought =>
  (text ?? "").split(",").flatMap((part): SoughtRow[] => {
    const [head, ...rest] = part.split(":");
    const not = head.startsWith("!");
    const kind = soughtKind(not ? head.slice(1) : head);
    if (!kind) return [];
    const said = Object.fromEntries(
      rest.flatMap((entry) => {
        const at = entry.indexOf("=");
        const field = kind.fields.find(({ key }) => key === entry.slice(0, at));
        const typed = decoded(entry.slice(at + 1));
        return field && typed && (!field.options || field.options.some(([value]) => value === typed)) ? [[field.key, typed]] : [];
      }),
    );
    return [{ kind: kind.kind, ...(not ? { not } : {}), said }];
  });
