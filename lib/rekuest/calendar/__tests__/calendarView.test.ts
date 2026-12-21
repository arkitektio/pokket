import { describe, expect, it } from "@jest/globals";
import { dateKey, dateOfKey, stepAnchor, viewDays, viewHolds } from "../calendarView";

describe("viewDays", () => {
  it("is whole weeks, Monday first, that hold the month", () => {
    const days = viewDays("month", new Date(2026, 11, 16));
    expect(days.length % 7).toBe(0);
    expect(days[0]!.getDay()).toBe(1);
    expect(days.some((day) => dateKey(day) === "2026-12-01")).toBe(true);
    expect(days.some((day) => dateKey(day) === "2026-12-31")).toBe(true);
  });
  it("is seven days for a week", () => {
    expect(viewDays("week", new Date(2026, 11, 16)).map(dateKey)).toEqual(
      ["14", "15", "16", "17", "18", "19", "20"].map((day) => `2026-12-${day}`),
    );
  });
});

describe("stepAnchor", () => {
  it("goes from 31 January to February, not past it", () => {
    expect(stepAnchor("month", new Date(2026, 0, 31), 1).getMonth()).toBe(1);
  });
});

describe("viewHolds", () => {
  it("leaves out the neighbouring months' days a month shows", () => {
    expect(viewHolds("month", new Date(2026, 11, 16), new Date(2027, 0, 1))).toBe(false);
    expect(viewHolds("week", new Date(2026, 11, 16), new Date(2026, 11, 20))).toBe(true);
  });
});

describe("dateOfKey", () => {
  it("reads back a day at local midnight, and nothing else", () => {
    expect(dateKey(dateOfKey("2026-12-21")!)).toBe("2026-12-21");
    expect(dateOfKey("soon")).toBeNull();
    expect(dateOfKey(undefined)).toBeNull();
  });
});
