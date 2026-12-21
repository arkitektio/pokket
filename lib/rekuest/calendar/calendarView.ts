/**
 * The calendar's views: which days a month, week or day shows, how to
 * step between them, where overlapping things sit side by side on a time
 * axis, and what a drag along that axis plans. Pure, so the grids only draw.
 */
import { DAY_MINUTES, SNAP_MINUTES, addDays, sameDay, startOfDay, startOfWeek, weekDays, weekText } from "./scheduleTime";

export const CALENDAR_VIEWS = ["month", "week", "day"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

const pad = (value: number) => String(value).padStart(2, "0");

/** `2026-12-14`, a local day in the address. */
export const dateKey = (at: Date) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

/** A `dateKey` back to its local midnight; null when it is not one. */
export const dateOfKey = (key: string | null | undefined): Date | null => {
  const match = key ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(key) : null;
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
};

/** The days a view shows: one, its Monday-to-Sunday week, or the whole weeks that hold the month. */
export const viewDays = (view: CalendarView, anchor: Date): Date[] => {
  if (view === "day") return [startOfDay(anchor)];
  if (view === "week") return weekDays(startOfWeek(anchor));
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const days: Date[] = [];
  for (let day = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1)); day <= last || days.length % 7; day = addDays(day, 1)) days.push(day);
  return days;
};

/** The view `by` steps on (back when negative); a month steps from its first, so 31 January is never 3 March. */
export const stepAnchor = (view: CalendarView, anchor: Date, by: number): Date => {
  if (view === "day") return addDays(startOfDay(anchor), by);
  if (view === "week") return addDays(startOfWeek(anchor), 7 * by);
  return new Date(anchor.getFullYear(), anchor.getMonth() + by, 1);
};

/** Whether `at` is in what the view is about (the month, not the days of its neighbours it shows). */
export const viewHolds = (view: CalendarView, anchor: Date, at: Date): boolean => {
  if (view === "month") return at.getFullYear() === anchor.getFullYear() && at.getMonth() === anchor.getMonth();
  return viewDays(view, anchor).some((day) => sameDay(day, at));
};

/** `December 2026`, `8 – 14 Dec 2026`, `Monday, 14 December 2026`. */
export const viewTitle = (view: CalendarView, anchor: Date): string => {
  if (view === "month") return anchor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  if (view === "week") return weekText(startOfWeek(anchor));
  return anchor.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

/** A local day at `minutes` past its midnight (1440 is the next midnight). */
export const atMinutes = (day: Date, minutes: number): Date => {
  const at = startOfDay(day);
  at.setHours(0, minutes, 0, 0);
  return at;
};

/**
 * How far into `day` it is at `now`, in minutes: 0 for a day still to come,
 * the whole day for one gone by. Nothing can be planned before it.
 */
export const pastMinutes = (day: Date, now: Date): number => {
  if (sameDay(day, now)) return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  return startOfDay(day) < startOfDay(now) ? DAY_MINUTES : 0;
};

/** The first step on `day`'s axis still to come at `now`: where a plan may start (the whole day when none is left). */
export const openFrom = (day: Date, now: Date, step = SNAP_MINUTES): number => Math.min(DAY_MINUTES, Math.ceil(pastMinutes(day, now) / step) * step);

/**
 * What a drag on `day` from minute `a` to minute `b` plans: its earlier end
 * snapped down, its later end snapped up, at least one step long, inside the
 * day, and starting no earlier than `earliest` (see `openFrom`). Either
 * direction works.
 */
export const dragSpan = (day: Date, a: number, b: number, step = SNAP_MINUTES, earliest = 0): { start: Date; end: Date } => {
  const from = Math.max(earliest, Math.floor(Math.min(a, b) / step) * step);
  let to = Math.min(DAY_MINUTES, Math.ceil(Math.max(a, b) / step) * step);
  if (to <= from) to = Math.min(DAY_MINUTES, from + step);
  const start = Math.min(from, to - step);
  return { start: atMinutes(day, start), end: atMinutes(day, to) };
};

export type Placed<T> = { item: T; from: number; to: number; column: number; columns: number };

/**
 * Things on one day's time axis (minutes) placed side by side where they
 * overlap: each goes in the first column free at its start, and every thing
 * in a run of overlapping ones shares that run's column count. `minimum` is
 * the length a short thing still takes up, as it is drawn that tall.
 */
export const placeInColumns = <T>(parts: readonly { item: T; from: number; to: number }[], minimum = 0): Placed<T>[] => {
  const sorted = [...parts].sort((a, b) => a.from - b.from || b.to - a.to);
  const placed: Placed<T>[] = [];
  let run: Placed<T>[] = [];
  let runEnd = -Infinity;
  let columnEnds: number[] = [];
  const close = () => {
    for (const part of run) part.columns = columnEnds.length;
    run = [];
    columnEnds = [];
  };
  for (const part of sorted) {
    const reaches = Math.max(part.to, part.from + minimum);
    if (part.from >= runEnd) close();
    let column = columnEnds.findIndex((end) => end <= part.from);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(reaches);
    } else columnEnds[column] = reaches;
    const next: Placed<T> = { item: part.item, from: part.from, to: part.to, column, columns: 1 };
    run.push(next);
    placed.push(next);
    runEnd = Math.max(runEnd, reaches);
  }
  close();
  return placed;
};
