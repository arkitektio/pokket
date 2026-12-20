import { describe, expect, it } from "@jest/globals";
import { inAnHour, isAhead, tomorrowMorning, whenLabel } from "../when";

const now = new Date(2026, 11, 20, 14, 7, 33);

describe("when a run starts", () => {
  it("is in an hour to the minute", () => {
    expect(inAnHour(now)).toEqual(new Date(2026, 11, 20, 15, 7, 0));
  });
  it("is tomorrow at nine", () => {
    expect(tomorrowMorning(now)).toEqual(new Date(2026, 11, 21, 9, 0, 0));
    expect(tomorrowMorning(new Date(2026, 11, 31, 23, 0))).toEqual(new Date(2027, 0, 1, 9, 0, 0));
  });
  it("is only a plan when ahead", () => {
    expect(isAhead(inAnHour(now), now)).toBe(true);
    expect(isAhead(new Date(2026, 11, 20, 14, 0), now)).toBe(false);
  });
  it("is named relative to today", () => {
    expect(whenLabel(inAnHour(now), now)).toMatch(/^today /);
    expect(whenLabel(tomorrowMorning(now), now)).toMatch(/^tomorrow /);
    expect(whenLabel(new Date(2026, 11, 25, 9), now)).not.toMatch(/^(today|tomorrow)/);
  });
});
