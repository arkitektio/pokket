import { describe, expect, it } from "@jest/globals";
import { dragSpan, openFrom, pastMinutes } from "../calendarView";

const now = new Date(2026, 11, 16, 14, 7, 30);
const today = new Date(2026, 11, 16);
const clock = (at: Date) => `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`;

describe("pastMinutes", () => {
  it("is the whole day for a day gone by", () => {
    expect(pastMinutes(new Date(2026, 11, 15), now)).toBe(24 * 60);
  });
  it("is nothing for a day to come", () => {
    expect(pastMinutes(new Date(2026, 11, 17), now)).toBe(0);
  });
  it("is how far today is", () => {
    expect(pastMinutes(today, now)).toBeCloseTo(14 * 60 + 7.5);
  });
});

describe("openFrom", () => {
  it("snaps today up to the next step", () => {
    expect(openFrom(today, now)).toBe(14 * 60 + 15);
  });
  it("is the whole day once it is over", () => {
    expect(openFrom(today, new Date(2026, 11, 16, 23, 50))).toBe(24 * 60);
    expect(openFrom(new Date(2026, 11, 15), now)).toBe(24 * 60);
  });
  it("is midnight for a day to come", () => {
    expect(openFrom(new Date(2026, 11, 17), now)).toBe(0);
  });
});

describe("dragSpan", () => {
  it("snaps out to whole steps", () => {
    const span = dragSpan(today, 14 * 60 + 20, 15 * 60 + 5);
    expect([clock(span.start), clock(span.end)]).toEqual(["14:15", "15:15"]);
  });
  it("starts no earlier than `earliest`", () => {
    const span = dragSpan(today, 14 * 60 + 8, 15 * 60, 15, openFrom(today, now));
    expect([clock(span.start), clock(span.end)]).toEqual(["14:15", "15:00"]);
  });
  it("keeps a step's length when the drag ends before `earliest`", () => {
    const span = dragSpan(today, 14 * 60 + 8, 14 * 60 + 10, 15, openFrom(today, now));
    expect([clock(span.start), clock(span.end)]).toEqual(["14:15", "14:30"]);
  });
});
