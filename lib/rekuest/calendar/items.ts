/**
 * What the calendar draws, from what the server says: a task over the time it
 * takes, how it looks (planned, running, held, done, dropped), what it is
 * about, the runs people started each day, and the things tasks book. Pure,
 * so the views only draw (orkestrator's CalendarItems, Bookings, Runs and
 * PlanDialog, without their markup).
 */
import {
  AgentKind,
  TaskEventKind,
  type CalendarRunFragment,
  type CalendarTaskFragment,
  type PlannableAgentFragment,
  type PlannableAgentsQuery,
} from "@/lib/rekuest/api/graphql";
import { clipToDay, sameDay, type Span } from "./scheduleTime";

/** A task on the calendar, over the time it takes (`occupiesFrom` → `occupiesUntil`). */
export type CalendarItem = { key: string; task: CalendarTaskFragment; span: Span };

export const calendarItems = (tasks: readonly CalendarTaskFragment[]): CalendarItem[] =>
  tasks.map((task) => ({ key: task.id, task, span: { start: Date.parse(task.occupiesFrom), end: Date.parse(task.occupiesUntil) } }));

/** The items that touch `day`, earliest first, each with its part of the day (minutes past midnight). */
export const itemsOnDay = (items: readonly CalendarItem[], day: Date) =>
  items
    .map((item) => ({ item, part: clipToDay(item.span, day) }))
    .filter((entry): entry is { item: CalendarItem; part: { from: number; to: number } } => entry.part != null)
    .sort((a, b) => a.part.from - b.part.from || b.part.to - a.part.to);

export type Look = "planned" | "held" | "done" | "dropped" | "running";

const DROPPED = new Set<string>([
  TaskEventKind.Cancelled,
  TaskEventKind.Denied,
  TaskEventKind.Failed,
  TaskEventKind.Critical,
  TaskEventKind.Lost,
  TaskEventKind.Interrupted,
]);

export const lookOf = (task: Pick<CalendarTaskFragment, "isDone" | "latestEventKind" | "notBefore">, now = Date.now()): Look => {
  if (task.isDone) return DROPPED.has(task.latestEventKind) ? "dropped" : "done";
  if (task.latestEventKind === TaskEventKind.Held) return "held";
  return task.notBefore && Date.parse(task.notBefore) > now ? "planned" : "running";
};

/** Whether a booking of the task overlaps another task's. */
export const clashes = (task: Pick<CalendarTaskFragment, "bookings">) => task.bookings.some((booking) => booking.clashes.length > 0);

/** A thing tasks book (a setup), or what a task is about: its structure and its id there. */
export type Thing = { identifier: string; object: string };

const asRef = (value: unknown): Thing | null => {
  if (!value || typeof value !== "object") return null;
  const { __identifier: identifier, object } = value as Record<string, unknown>;
  return typeof identifier === "string" && object != null ? { identifier, object: String(object) } : null;
};

/** What the task is about: its first structure argument (a perform's protocol). */
export const subjectOf = (task: Pick<CalendarTaskFragment, "args">): Thing | null => {
  const args = task.args && typeof task.args === "object" ? Object.values(task.args as Record<string, unknown>) : [];
  for (const value of args) {
    const found = asRef(value) ?? (Array.isArray(value) ? asRef(value[0]) : null);
    if (found) return found;
  }
  return null;
};

/** A person's answer to being booked, when it is not yes. */
export const ANSWER_TEXT: Record<string, string> = { REQUESTED: "not answered", DECLINED: "declined" };

/** One string for a thing, as the calendar's `resource` filter carries it. */
export const thingKey = (thing: Thing) => `${thing.identifier}:${thing.object}`;

export const thingOfKey = (key: string | null | undefined): Thing | null => {
  const at = key ? key.lastIndexOf(":") : -1;
  return key && at > 0 && at < key.length - 1 ? { identifier: key.slice(0, at), object: key.slice(at + 1) } : null;
};

/** The calendar, showing only what books `thing`. */
export const calendarOf = (thing: Thing) => `/calendar?resource=${encodeURIComponent(thingKey(thing))}`;

/** The runs people started on each of `days` (planned ones are on the calendar already), by `toDateString`. */
export const runsByDay = (runs: readonly CalendarRunFragment[], days: readonly Date[]) => {
  const started = runs.filter((run) => !run.notBefore);
  return new Map(days.map((day) => [day.toDateString(), started.filter((run) => sameDay(new Date(run.createdAt), day))]));
};

/** The people, then the apps (the apps list may hold people too). */
export const plannable = (data: PlannableAgentsQuery | undefined): PlannableAgentFragment[] => [
  ...(data?.people ?? []),
  ...(data?.apps ?? []).filter((agent) => agent.kind !== AgentKind.Human),
];

export const isPerson = (agent: Pick<PlannableAgentFragment, "kind">) => agent.kind === AgentKind.Human;

/** Merge the second query's tasks into the first's (Person and App add up), each task once. */
export const mergeTasks = <T extends { id: string }>(first: readonly T[] | undefined, second: readonly T[] | undefined): T[] | undefined => {
  if (!second) return first ? [...first] : undefined;
  const seen = new Set((first ?? []).map((task) => task.id));
  return [...(first ?? []), ...second.filter((task) => !seen.has(task.id))];
};

/** Seconds before its time a planned task reminds; null is the server's default (15 minutes). */
export const REMIND_CHOICES: { value: number | null; label: string }[] = [
  { value: 0, label: "Not before" },
  { value: 5 * 60, label: "5 min" },
  { value: null, label: "15 min" },
  { value: 30 * 60, label: "30 min" },
  { value: 60 * 60, label: "1 hour" },
  { value: 24 * 60 * 60, label: "1 day" },
];

/** The next quarter hour from `now`: where a plan without a time starts. */
export const nextQuarter = (now: number) => new Date(Math.ceil(now / (15 * 60_000)) * 15 * 60_000);
