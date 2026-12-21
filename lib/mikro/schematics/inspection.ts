import { formatDisplay } from "./quantities";

/**
 * Everything a schematic was drawn from, element by element, as
 * orkestrator-next's `SchematicInspector.tsx` lists it: the picture shows
 * what fits and a tap shows a part; this lists all of it, unrecorded fields
 * included (as "—"), so nothing is only on the server.
 */

export type SettingLike = {
  name: string;
  quantity?: string | number | null;
  text?: string | null;
  number?: number | null;
  flag?: boolean | null;
};

/**
 * A `Setting` is a tagged union by which field is non-null: whichever one the
 * server filled, and nothing rather than "null" when none is.
 */
export const settingValue = (setting: SettingLike): string | null => {
  if (setting.quantity != null) return formatDisplay(setting.quantity);
  if (setting.text != null && setting.text !== "") return setting.text;
  if (setting.number != null) return String(setting.number);
  if (setting.flag != null) return setting.flag ? "on" : "off";
  return null;
};

export type DeviceLike = {
  kind?: string | null;
  label: string;
  settings: readonly SettingLike[];
};

export type InspectRow = { label: string; value: string | null };

export type InspectSection = {
  id: string;
  title: string;
  kind?: string;
  /** The drawing's part this section describes (lit while hovered). */
  part?: string;
  rows: InspectRow[];
};

export type SchematicInspection = {
  /** Popover heading, e.g. "MR scanner". */
  title: string;
  sections: InspectSection[];
  /** The record as the server sent it, for "Copy JSON". */
  raw?: unknown;
};

/** One section per recorded device, one row per setting. */
export const deviceSections = (devices: readonly DeviceLike[] | null | undefined): InspectSection[] =>
  (devices ?? []).map((device, index) => ({
    id: `device-${index}`,
    title: device.label,
    kind: device.kind ?? "device",
    rows: device.settings.map((setting) => ({ label: setting.name, value: settingValue(setting) })),
  }));

const words = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();

const scalar = (value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "object") return null;
  return String(value);
};

/**
 * Every field of a record as rows, whatever its type: the generic half of an
 * inspection, so a field the server adds shows up without a code change.
 * Nested records flatten ("x 1 · y 2" when all their fields are plain, else
 * one row per field under the parent's name); lists of plain values join.
 */
export const fieldRows = (record: object, skip: readonly string[] = [], prefix = ""): InspectRow[] => {
  const rows: InspectRow[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (key === "__typename" || skip.includes(key)) continue;
    const label = prefix ? `${prefix} ${words(key)}` : words(key);
    if (Array.isArray(value)) {
      if (value.every((item) => typeof item !== "object" || item === null)) {
        rows.push({ label, value: value.length ? value.map((item) => scalar(item) ?? "—").join(", ") : null });
      } else {
        value.forEach((item, index) => rows.push(...fieldRows(item as object, [], `${label} ${index + 1}`)));
      }
    } else if (value !== null && typeof value === "object") {
      const entries = Object.entries(value).filter(([inner]) => inner !== "__typename");
      if (entries.every(([, inner]) => inner === null || typeof inner !== "object")) {
        const filled = entries.filter(([, inner]) => scalar(inner) !== null);
        rows.push({ label, value: filled.length ? filled.map(([inner, v]) => `${words(inner)} ${scalar(v)}`).join(" · ") : null });
      } else {
        rows.push(...fieldRows(value, [], label));
      }
    } else {
      rows.push({ label, value: scalar(value) });
    }
  }
  return rows;
};

/** The record without GraphQL's `__typename` bookkeeping. */
export const rawJson = (raw: unknown): string =>
  JSON.stringify(raw, (key, value) => (key === "__typename" ? undefined : value), 2);
