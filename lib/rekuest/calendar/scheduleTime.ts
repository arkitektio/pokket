/**
 * Time on the calendar: weeks start on Monday, days are local days, and a
 * span is cut into the days it touches as minutes past local midnight. Pure,
 * so the grids only draw.
 */

export const DAY_MINUTES = 24 * 60;
export const MINUTE_MS = 60_000;

/** The minutes a slot snaps to when picked. */
export const SNAP_MINUTES = 15;

/** A stretch of time as epoch milliseconds. */
export type Span = { start: number; end: number };

export const startOfDay = (at: Date): Date => new Date(at.getFullYear(), at.getMonth(), at.getDate());

/** Days on: calendar days, so a day across a clock change is still one day. */
export const addDays = (at: Date, days: number): Date => {
  const next = new Date(at);
  next.setDate(next.getDate() + days);
  return next;
};

/** The Monday of its week, at midnight. */
export const startOfWeek = (at: Date): Date => {
  const day = startOfDay(at);
  return addDays(day, -((day.getDay() + 6) % 7));
};

export const weekDays = (weekStart: Date): Date[] => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));

export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const minutesInto = (at: Date) => at.getHours() * 60 + at.getMinutes() + at.getSeconds() / 60;

/** The part of `span` on `day`, as minutes past its midnight (0 to 1440); null when it misses the day. */
export const clipToDay = (span: Span, day: Date): { from: number; to: number } | null => {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  const start = Math.max(span.start, dayStart);
  const end = Math.min(span.end, dayEnd);
  if (end <= start) return null;
  return { from: minutesInto(new Date(start)), to: end >= dayEnd ? DAY_MINUTES : minutesInto(new Date(end)) };
};

export const clockOf = (minutes: number): string => {
  const clamped = Math.max(0, Math.min(DAY_MINUTES, Math.round(minutes)));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
};

export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** `09:00`, in the viewer's clock. */
export const timeText = (at: Date | string | number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** `09:00–10:30`; one without an end is its start. */
export const rangeText = (start: Date | string | number, end?: Date | string | number | null) =>
  end != null ? `${timeText(start)}–${timeText(end)}` : timeText(start);

/** `8 – 14 Dec 2026`. */
export const weekText = (weekStart: Date): string => {
  const last = addDays(weekStart, 6);
  const sameMonth = last.getMonth() === weekStart.getMonth();
  const first = weekStart.toLocaleDateString(undefined, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" });
  return `${first} – ${last.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
};

const pad = (value: number) => String(value).padStart(2, "0");

/** A time as a `datetime-local` input holds it, in the viewer's clock; empty for none. */
export const toLocalInput = (at?: Date | string | number | null): string => {
  if (at == null || at === "") return "";
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A `datetime-local` value back to a time; null when empty or not one. */
export const fromLocalInput = (value: string): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
