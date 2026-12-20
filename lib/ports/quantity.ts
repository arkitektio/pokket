/**
 * A quantity as rekuest carries it: one wire string, magnitude then unit
 * ("100 ms"), as bsx's `QuantityField` writes it.
 */
export type Quantity = { magnitude: string; unit: string };

/** The units on offer: the port's proposed ones, its reference unit first when it is not among them. */
export const quantityUnits = (proposed: readonly string[] | null | undefined, reference: string | null | undefined): string[] => {
  const units = [...(proposed ?? [])].filter(Boolean);
  return reference && !units.includes(reference) ? [reference, ...units] : units;
};

/** A wire string (or a bare number) apart; nothing yet is an empty magnitude in `fallbackUnit`. */
export const parseQuantity = (value: unknown, fallbackUnit = ""): Quantity => {
  if (typeof value === "number") return { magnitude: String(value), unit: fallbackUnit };
  if (typeof value !== "string" || value.trim() === "") return { magnitude: "", unit: fallbackUnit };
  const match = /^\s*([-+]?[\d.,eE+-]*)\s*(.*?)\s*$/.exec(value);
  return { magnitude: (match?.[1] ?? "").replace(",", "."), unit: match?.[2] || fallbackUnit };
};

/** Back to the wire: null for no magnitude, the bare magnitude when there is no unit. */
export const formatQuantity = ({ magnitude, unit }: Quantity): string | null => {
  const number = magnitude.trim();
  if (number === "") return null;
  return unit ? `${number} ${unit}` : number;
};
