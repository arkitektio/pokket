import { formatDisplay, parseQuantity, toBase } from "./quantities";

/**
 * Reading the hardware spokes' quantity strings for a drawing. The backend
 * writes pint's short form ("-70 mV", "12 MΩ", "3 T", "9 deg", "309.15 K");
 * labels echo it through `formatDisplay`, and only what a picture needs to
 * MEASURE (a time for the sequence diagram, an angle for a tilt) is parsed.
 */

type Raw = string | number | null | undefined;

/** The value as written, or null when nothing was recorded. */
export const shown = (value: Raw): string | null =>
  value == null || value === "" ? null : formatDisplay(value);

/** Milliseconds, or null when absent or unreadable. */
export const millis = (value: Raw): number | null => {
  if (value == null || value === "") return null;
  const ms = toBase(value, "time");
  return Number.isFinite(ms) ? ms : null;
};

/** Degrees, or null. Accepts deg / degree / ° and rad. */
export const degrees = (value: Raw): number | null => {
  const { magnitude, unit } = parseQuantity(value);
  if (magnitude == null) return null;
  const u = unit.trim().toLowerCase();
  if (u === "" || u === "deg" || u === "degree" || u === "degrees" || u === "°") return magnitude;
  if (u === "rad" || u === "radian" || u === "radians") return (magnitude * 180) / Math.PI;
  return null;
};

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/**
 * A temperature as a lab reads it. The backend stores kelvin (the quantity
 * model cannot carry °C, an affine unit), but nobody keeps a bath at 309 K.
 */
export const celsius = (value: Raw): string | null => {
  const { magnitude, unit } = parseQuantity(value);
  if (magnitude == null) return shown(value);
  const u = unit.trim();
  if (u === "K" || u === "kelvin") return `${round(magnitude - 273.15)} °C`;
  if (u === "degC" || u === "°C") return `${round(magnitude)} °C`;
  return shown(value);
};

/** A plain number to a few significant digits, for unitless factors. */
export const plain = (value: number | null | undefined): string | null =>
  value == null || !Number.isFinite(value) ? null : String(round(value, 2));

/** An angle as one reads it: "9°", not pint's "9 deg". */
export const angleText = (value: Raw): string | null => {
  const deg = degrees(value);
  return deg == null ? shown(value) : `${round(deg, 1)}°`;
};
