/**
 * The calendar's views: which days a month, week or day shows, and how to
 * step between them. Pure, so the grids only draw.
 */
import { addDays, sameDay, startOfDay, startOfWeek, weekDays, weekText } from "./scheduleTime";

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
