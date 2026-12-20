import { describe, expect, it, jest } from "@jest/globals";

import { BehaviourType } from "../api/graphql";
import { amountText, bandPosition, expiryOf, groupBehaviours, offerText, toNanometers } from "../behaviours";

// The generated hooks load Apollo and toasts; only the enums are needed here.
jest.mock("../funcs", () => ({}));

describe("behaviours", () => {
  it("reads lengths as nanometres", () => {
    expect(toNanometers("488 nm")).toBe(488);
    expect(toNanometers("0.52 µm")).toBeCloseTo(520);
    expect(toNanometers(561)).toBe(561);
    expect(toNanometers("far")).toBeNull();
    expect(toNanometers(null)).toBeNull();
  });

  it("places a peak on the band", () => {
    expect(bandPosition(340)).toBe(0);
    expect(bandPosition(2000)).toBe(1);
    expect(bandPosition(560)).toBeCloseTo(0.5);
  });

  it("says an offer as a vendor would", () => {
    expect(offerText({ vendor: "Abcam", catalogNumber: "ab150169", packSize: "500 µg" })).toBe("Abcam ab150169 · 500 µg");
    expect(offerText({ vendor: "Sigma" })).toBe("Sigma");
  });

  it("says how far off an expiry is", () => {
    const today = new Date(2026, 11, 20);
    expect(expiryOf("2026-12-17", today)).toEqual({ text: "expired 3 days ago", tone: "expired" });
    expect(expiryOf("2026-12-20", today)).toEqual({ text: "expires today", tone: "soon" });
    expect(expiryOf("2027-03-01", today).tone).toBe("later");
  });

  it("groups behaviours in the order they are told", () => {
    const groups = groupBehaviours([
      { type: BehaviourType.Orderable },
      { type: BehaviourType.Binds },
      { type: BehaviourType.Orderable },
    ]);
    expect(groups.map((g) => [g.type, g.items.length])).toEqual([
      [BehaviourType.Binds, 1],
      [BehaviourType.Orderable, 2],
    ]);
  });

  it("says an amount without trailing zeros", () => {
    expect(amountText(12.5, "ml")).toBe("12.5 ml");
    expect(amountText(3, "vials")).toBe("3 vials");
  });
});
