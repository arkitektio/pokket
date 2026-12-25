/**
 * The units a recording's quantities come in. The server spells them out ("5
 * milliwatt", "0.12 siemens / centimeter ** 2"); a panel shows the symbol, and
 * adding two values or running from one to another needs them in one unit.
 *
 * Only what settings are stated in. A unit not known here is shown as it was
 * spelled and is never converted: a wrong factor is worse than no answer.
 */

type Unit = {
  symbol: string;
  /** What it measures: only two of the same convert. */
  of: string;
  scale: number;
  /** Where its zero sits. A temperature scale; everything else has none. */
  offset?: number;
};

const PREFIXES: [string, string, number][] = [
  ["femto", "f", 1e-15],
  ["pico", "p", 1e-12],
  ["nano", "n", 1e-9],
  ["micro", "µ", 1e-6],
  ["milli", "m", 1e-3],
  ["centi", "c", 1e-2],
  ["kilo", "k", 1e3],
  ["mega", "M", 1e6],
  ["giga", "G", 1e9],
];

const PREFIXED: [string, string][] = [
  ["meter", "m"],
  ["second", "s"],
  ["watt", "W"],
  ["volt", "V"],
  ["ampere", "A"],
  ["hertz", "Hz"],
  ["radian", "rad"],
  ["kelvin", "K"],
  ["joule", "J"],
  ["siemens", "S"],
  ["ohm", "Ω"],
  ["farad", "F"],
  ["tesla", "T"],
  ["pascal", "Pa"],
  ["molar", "M"],
  ["gram", "g"],
  ["gray", "Gy"],
  ["coulomb", "C"],
  ["electron_volt", "eV"],
];

const UNITS = new Map<string, Unit>();
for (const [name, symbol] of PREFIXED) {
  UNITS.set(name, { symbol, of: name, scale: 1 });
  for (const [prefix, short, scale] of PREFIXES) {
    UNITS.set(prefix + name, { symbol: short + symbol, of: name, scale });
  }
}
const others: [string, Unit][] = [
  ["minute", { symbol: "min", of: "second", scale: 60 }],
  ["hour", { symbol: "h", of: "second", scale: 3600 }],
  ["day", { symbol: "d", of: "second", scale: 86400 }],
  ["degree", { symbol: "°", of: "radian", scale: Math.PI / 180 }],
  ["degree_Celsius", { symbol: "°C", of: "kelvin", scale: 1, offset: 273.15 }],
  ["angstrom", { symbol: "Å", of: "meter", scale: 1e-10 }],
  ["elementary_charge", { symbol: "e⁻", of: "elementary_charge", scale: 1 }],
  ["percent", { symbol: "%", of: "percent", scale: 1 }],
];
for (const [name, unit] of others) UNITS.set(name, unit);
for (const unit of [...UNITS.values()]) {
  if (!UNITS.has(unit.symbol)) UNITS.set(unit.symbol, unit);
}

const SUPERSCRIPT: Record<string, string> = { "2": "²", "3": "³" };

/** A unit as a panel shows it: "milliwatt / centimeter ** 2" is "mW/cm²". */
export const unitSymbol = (unit: string): string =>
  unit
    .replace(/[A-Za-z_µÅ]+/g, (word) => UNITS.get(word)?.symbol ?? word)
    .replace(/\s*\*\*\s*([23])\b/g, (_, power: string) => SUPERSCRIPT[power])
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*\*\s*/g, "·");

/**
 * A number in another unit; null when the two do not measure the same. `step`
 * is a difference, which has no meaning between two temperature scales.
 */
export const convert = (
  value: number,
  from: string | null,
  to: string | null,
  step = false,
): number | null => {
  if (from === to) return value;
  const [a, b] = [UNITS.get(from ?? ""), UNITS.get(to ?? "")];
  if (!a || !b || a.of !== b.of) return null;
  if (step && (a.offset || b.offset)) return null;
  return (value * a.scale + (a.offset ?? 0) - (b.offset ?? 0)) / b.scale;
};

const QUANTITY = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(.*?)\s*$/;

/** "5 milliwatt" as its number and its unit. */
export const readQuantity = (said: string): { number: number; unit: string | null } | null => {
  const match = QUANTITY.exec(said);
  if (!match) return null;
  const unit = match[2] === "" || match[2] === "dimensionless" ? null : match[2];
  return { number: Number(match[1]), unit };
};

/** A number as short as it can be said: float noise off, nothing real lost. */
export const shortNumber = (value: number): string => String(Number(value.toPrecision(6)));
