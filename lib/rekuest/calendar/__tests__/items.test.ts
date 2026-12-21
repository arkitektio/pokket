import { describe, expect, it, jest } from "@jest/globals";

import { AgentKind, type CalendarRunFragment, type CalendarTaskFragment, TaskEventKind } from "@/lib/rekuest/api/graphql";
import { calendarItems, itemsOnDay, lookOf, mergeTasks, nextQuarter, plannable, runsByDay, subjectOf, thingKey, thingOfKey } from "../items";
import { planRoute, scheduleOfParams } from "../planRoute";
import { dateKey, dateOfKey, stepAnchor, viewDays, viewHolds } from "../calendarView";

// The generated hooks pull in toasts; only the enums are needed here.
jest.mock("@/lib/rekuest/funcs", () => ({}));

const task = (over: Partial<CalendarTaskFragment>): CalendarTaskFragment => ({
  id: "1",
  isDone: false,
  latestEventKind: TaskEventKind.Queued,
  notBefore: null,
  durationExplicit: false,
  occupiesFrom: new Date(2026, 11, 16, 9).toISOString(),
  occupiesUntil: new Date(2026, 11, 16, 10).toISOString(),
  overdue: false,
  splitAcrossRooms: false,
  args: {},
  action: { id: "a", name: "Image" },
  agent: null,
  bookings: [],
  ...over,
});

describe("lookOf", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  it("tells planned from due", () => {
    expect(lookOf(task({ notBefore: "2026-12-17T00:00:00Z" }), now)).toBe("planned");
    expect(lookOf(task({ notBefore: "2026-12-15T00:00:00Z" }), now)).toBe("running");
  });
  it("tells done from dropped, and held", () => {
    expect(lookOf(task({ isDone: true, latestEventKind: TaskEventKind.Completed }), now)).toBe("done");
    expect(lookOf(task({ isDone: true, latestEventKind: TaskEventKind.Cancelled }), now)).toBe("dropped");
    expect(lookOf(task({ latestEventKind: TaskEventKind.Held }), now)).toBe("held");
  });
});

describe("subjectOf", () => {
  it("is the first structure argument, alone or first in a list", () => {
    expect(subjectOf(task({ args: { n: 3, p: { __identifier: "@mikro/protocol", object: 7 } } }))).toEqual({ identifier: "@mikro/protocol", object: "7" });
    expect(subjectOf(task({ args: { list: [{ __identifier: "@mikro/image", object: "2" }] } }))).toEqual({ identifier: "@mikro/image", object: "2" });
    expect(subjectOf(task({ args: { n: 3 } }))).toBeNull();
  });
});

describe("things", () => {
  it("round-trip through their key, split at its last colon", () => {
    const thing = { identifier: "@mikro/setup", object: "a:b" };
    expect(thingOfKey(thingKey(thing))).toEqual({ identifier: "@mikro/setup:a", object: "b" });
    expect(thingOfKey(thingKey({ identifier: "@mikro/setup", object: "4" }))).toEqual({ identifier: "@mikro/setup", object: "4" });
    expect(thingOfKey("nothing")).toBeNull();
    expect(thingOfKey(null)).toBeNull();
  });
});

describe("itemsOnDay", () => {
  it("clips to the day and sorts by start", () => {
    const items = calendarItems([
      task({ id: "late", occupiesFrom: new Date(2026, 11, 16, 15).toISOString(), occupiesUntil: new Date(2026, 11, 16, 16).toISOString() }),
      task({ id: "over", occupiesFrom: new Date(2026, 11, 15, 22).toISOString(), occupiesUntil: new Date(2026, 11, 16, 2).toISOString() }),
      task({ id: "other", occupiesFrom: new Date(2026, 11, 17, 9).toISOString(), occupiesUntil: new Date(2026, 11, 17, 10).toISOString() }),
    ]);
    const on = itemsOnDay(items, new Date(2026, 11, 16));
    expect(on.map((entry) => entry.item.key)).toEqual(["over", "late"]);
    expect(on[0]!.part).toEqual({ from: 0, to: 120 });
  });
});

describe("runsByDay", () => {
  it("keeps the runs started on each day, not the planned ones", () => {
    const run = (id: string, createdAt: Date, notBefore: string | null = null) =>
      ({ id, createdAt: createdAt.toISOString(), notBefore, isDone: true, latestEventKind: TaskEventKind.Completed, action: { id: "a", name: "x" } }) as CalendarRunFragment;
    const day = new Date(2026, 11, 16);
    const map = runsByDay([run("a", new Date(2026, 11, 16, 8)), run("b", new Date(2026, 11, 16, 9), "x"), run("c", new Date(2026, 11, 17, 9))], [day]);
    expect(map.get(day.toDateString())!.map((r) => r.id)).toEqual(["a"]);
  });
});

describe("plannable and mergeTasks", () => {
  it("lists people, then apps that are not people", () => {
    const agent = (id: string, kind: AgentKind) => ({ id, kind }) as never;
    const listed = plannable({ people: [agent("p", AgentKind.Human)], apps: [agent("h", AgentKind.Human), agent("w", AgentKind.Websocket)] });
    expect(listed.map((a) => a.id)).toEqual(["p", "w"]);
  });
  it("adds the second query's tasks once", () => {
    expect(mergeTasks([{ id: "1" }], [{ id: "1" }, { id: "2" }])).toEqual([{ id: "1" }, { id: "2" }]);
    expect(mergeTasks(undefined, undefined)).toBeUndefined();
  });
});

describe("plan route", () => {
  it("carries time, length and reminder", () => {
    const at = new Date("2026-12-16T09:00:00Z");
    const route = planRoute("i1", at, 90, 300);
    expect(route).toBe("/implementations/i1?notBefore=2026-12-16T09%3A00%3A00.000Z&minutes=90&remind=300");
    expect(scheduleOfParams({ notBefore: at.toISOString(), minutes: "90", remind: "300" })).toEqual({
      notBefore: at.toISOString(),
      durationSeconds: 5400,
      remindBeforeSeconds: 300,
    });
  });
  it("leaves the reminder to the server when none is picked, and nothing without a time", () => {
    expect(planRoute("i1", new Date("2026-12-16T09:00:00Z"), 60, null)).not.toContain("remind");
    expect(scheduleOfParams({ notBefore: "2026-12-16T09:00:00Z", minutes: "60" })).toEqual({ notBefore: "2026-12-16T09:00:00.000Z", durationSeconds: 3600 });
    expect(scheduleOfParams({})).toBeNull();
    expect(scheduleOfParams({ notBefore: "soon" })).toBeNull();
  });
  it("starts a plan without a time at the next quarter hour", () => {
    expect(nextQuarter(Date.parse("2026-12-16T09:07:00Z"))).toEqual(new Date("2026-12-16T09:15:00Z"));
  });
});

describe("calendar views", () => {
  it("round-trips a day through its key", () => {
    const day = new Date(2026, 0, 5);
    expect(dateKey(day)).toBe("2026-01-05");
    expect(dateOfKey("2026-01-05")).toEqual(day);
    expect(dateOfKey("tomorrow")).toBeNull();
  });
  it("shows whole Monday-first weeks for a month", () => {
    const days = viewDays("month", new Date(2026, 11, 16));
    expect(days.length % 7).toBe(0);
    expect(days[0]!.getDay()).toBe(1);
    expect(days[0]).toEqual(new Date(2026, 10, 30));
  });
  it("steps a month from its first, so 31 January is never 3 March", () => {
    expect(stepAnchor("month", new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 1));
    expect(viewHolds("month", new Date(2026, 1, 1), new Date(2026, 1, 20))).toBe(true);
  });
});
