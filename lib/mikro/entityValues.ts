import { BehaviourType, type EntityParameterFragment, ParameterType } from "@/lib/mikro/api/graphql";

/**
 * Editing an entity's attributes (orkestrator's `parameterFields`): what a
 * stored value reads as in an input, the typed value an input stands for, and
 * which keys a save sends. Pure, so it can be tested without a phone.
 */

export type Spec = Pick<EntityParameterFragment, "key" | "type"> & Partial<Pick<EntityParameterFragment, "label" | "unit" | "choices" | "min" | "max">>;

/** What an input holds: text for most, a boolean for a switch, nothing when blank. */
export type Raw = string | boolean | undefined;

/** Kinds are picked, peaks and stains are several numbers: set in the edit sheet, never in a cell (as orkestrator). */
export const inlineEditable = (spec: Spec) => spec.type !== ParameterType.Kinds && spec.type !== ParameterType.Peaks && spec.type !== ParameterType.Stain;

/** Kinds need a kind picker pokket does not have: they stay as they are. */
export const sheetEditable = (spec: Spec) => spec.type !== ParameterType.Kinds;

const two = (n: number) => String(n).padStart(2, "0");

/** A day as the server keeps it (`2026-12-21`), from the phone's own calendar: not UTC, which may be another day. */
export const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** A kept day as a date at local midnight; `new Date("2026-12-21")` would be UTC midnight. */
export const dateOf = (day: unknown): Date | null => {
  if (typeof day !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

/** "495, 519" or "495 → 519" (excitation, emission) or "519" (emission): peaks in nm. */
export const peaksOf = (text: string, key: string): { excitation?: number; emission: number } => {
  const numbers = text
    .split(/[^0-9.]+/)
    .filter(Boolean)
    .map(Number);
  if (numbers.length === 0 || numbers.length > 2 || numbers.some(Number.isNaN)) throw new Error(`${key} is its peaks in nm: "495, 519" (excitation, emission) or "519"`);
  return numbers.length === 2 ? { excitation: numbers[0], emission: numbers[1] } : { emission: numbers[0] };
};

/** "0.65, 0.70, 0.29": an RGB optical density, three numbers none negative. */
const vectorOf = (text: string, what: string): number[] => {
  const numbers = text
    .split(/[^0-9.eE-]+/)
    .filter(Boolean)
    .map(Number);
  if (numbers.length !== 3 || numbers.some((n) => Number.isNaN(n) || n < 0)) throw new Error(`${what} is three optical densities, red, green, blue: "0.65, 0.70, 0.29"`);
  return numbers;
};

/** "540" (absorbance, nm), "0.65, 0.70, 0.29" (vector), or both split by ";": a stain. */
export const stainOf = (text: string, key: string): { absorbance?: number; vector?: number[] } => {
  const stain: { absorbance?: number; vector?: number[] } = {};
  for (const part of text
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)) {
    if (part.split(/[^0-9.eE-]+/).filter(Boolean).length === 3) stain.vector = vectorOf(part, key);
    else if (!Number.isNaN(Number.parseFloat(part))) stain.absorbance = Number.parseFloat(part);
    else throw new Error(`${key} is a stain: "540" (absorbance, nm), "0.65, 0.70, 0.29" (vector), or both split by ";"`);
  }
  if (stain.absorbance === undefined && !stain.vector) throw new Error(`${key} is a stain: its absorbance in nm, its vector, or both`);
  return stain;
};

/** A kept value as an input holds it. */
export const rawOf = (spec: Spec, value: unknown): Raw => {
  if (value === undefined || value === null) return undefined;
  if (spec.type === ParameterType.Bool) return typeof value === "boolean" ? value : value === "true";
  if (spec.type === ParameterType.Peaks && typeof value === "object") {
    const peaks = value as { excitation?: number | null; emission?: number };
    return peaks.excitation != null ? `${peaks.excitation}, ${peaks.emission}` : String(peaks.emission ?? "");
  }
  if (spec.type === ParameterType.Stain && typeof value === "object") {
    const stain = value as { absorbance?: number | null; vector?: number[] | null };
    return [stain.absorbance != null ? String(stain.absorbance) : "", stain.vector?.join(", ") ?? ""].filter(Boolean).join("; ");
  }
  if (Array.isArray(value)) return value.map(String).join(", ");
  return String(value);
};

/**
 * The typed value the server checks, or `null` for a blank (which removes it).
 * Throws, with what it should be, for one that cannot be.
 */
export const parseRaw = (spec: Spec, raw: Raw): unknown => {
  if (spec.type === ParameterType.Bool) return raw === undefined || raw === "" ? null : raw === true || raw === "true";
  if (raw === undefined || typeof raw === "boolean") return null;
  const text = raw.trim();
  if (text === "") return null;
  switch (spec.type) {
    case ParameterType.Peaks:
      return peaksOf(text, spec.key);
    case ParameterType.Stain:
      return stainOf(text, spec.key);
    case ParameterType.Choice: {
      const choices = spec.choices ?? [];
      if (choices.length && !choices.some((choice) => choice.value === text))
        throw new Error(`${spec.key} is one of ${choices.map((choice) => choice.label?.trim() || choice.value).join(", ")}`);
      return text;
    }
    case ParameterType.Date:
      if (!dateOf(text)) throw new Error(`${spec.key} is a day, as 2026-12-21`);
      return text.slice(0, 10);
    case ParameterType.Int:
    case ParameterType.Float: {
      // A German keypad types the decimal comma.
      const number = Number(text.replace(",", "."));
      if (Number.isNaN(number) || (spec.type === ParameterType.Int && !Number.isInteger(number)))
        throw new Error(`${spec.key} is ${spec.type === ParameterType.Int ? "a whole number" : "a number"}, not ${JSON.stringify(text)}`);
      if (spec.min != null && number < spec.min) throw new Error(`${spec.key} is at least ${spec.min}, not ${number}`);
      if (spec.max != null && number > spec.max) throw new Error(`${spec.key} is at most ${spec.max}, not ${number}`);
      return number;
    }
    default:
      return text;
  }
};

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * What a save sends: only the keys whose value changed, `null` for one
 * blanked. Keys kept from a blind user are never sent (the server refuses
 * the whole save for one).
 */
export const attributePatch = (before: unknown, after: Record<string, unknown>, withheld: readonly string[] = []): Record<string, unknown> => {
  const was = (before ?? {}) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(after)) {
    if (withheld.includes(key)) continue;
    if (!sameValue(was[key], value)) patch[key] = value ?? null;
  }
  return patch;
};

/** The attributes after a patch is merged in, as the server merges it: a null removes the key. */
export const mergeAttributes = (before: unknown, patch: Record<string, unknown>): Record<string, unknown> => {
  const merged: Record<string, unknown> = { ...((before ?? {}) as Record<string, unknown>), ...patch };
  for (const key of Object.keys(merged)) if (merged[key] === null || merged[key] === undefined) delete merged[key];
  return merged;
};

/** What a cell shows: yes/no for a flag, the choice's label, peaks and stains as typed. */
export const valueText = (spec: Spec, value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  if (spec.type === ParameterType.Bool) return value === true || value === "true" ? "yes" : "no";
  if (spec.type === ParameterType.Choice) {
    const choice = spec.choices?.find((c) => c.value === value);
    return choice?.label?.trim() || String(value);
  }
  if (spec.type === ParameterType.Peaks || spec.type === ParameterType.Stain) return (rawOf(spec, value) as string) || null;
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/** A person's kind names its entities by pseudonym: who they are goes through `setIdentity`, not a rename (as the server checks it). */
export const nameEditable = (behaviours: readonly { type: BehaviourType; pseudonymTemplate?: string | null }[]) =>
  !behaviours.some((behaviour) => behaviour.type === BehaviourType.Identifiable && !!behaviour.pseudonymTemplate);

/**
 * The keys whose input was touched. Only those are read and sent: an
 * untouched value the kind would no longer take (a choice since dropped)
 * must not block a save, nor be saved again in another spelling.
 */
export const changedKeys = (initial: Record<string, Raw>, current: Record<string, Raw>): string[] =>
  Object.keys(current).filter((key) => (initial[key] ?? "") !== (current[key] ?? ""));
