import { describe, expect, it, jest } from "@jest/globals";

import { SlotLabelling } from "../api/graphql";
import { axisLabels, conditionsText, fillText, layoutText, pathText, placeText, sameSlot } from "../storage";

// The generated hooks load Apollo and toasts; only the enums are needed here.
jest.mock("../funcs", () => ({}));

describe("storage facts", () => {
  it("says a layout as its grid", () => {
    expect(layoutText({ rows: 9, columns: 9 })).toBe("9 × 9");
    expect(layoutText({ rows: 8, columns: 12, levels: 3 })).toBe("8 × 12 × 3 levels");
    expect(layoutText(null)).toBeUndefined();
  });

  it("says how it is kept, with a real minus", () => {
    expect(conditionsText({ temperature: -80, note: "keep dark" })).toBe("−80 °C · keep dark");
    expect(conditionsText({ temperature: 4 })).toBe("4 °C");
    expect(conditionsText({ temperature: null, note: " " })).toBeUndefined();
  });

  it("says how full it is, by slots or by count", () => {
    expect(fillText({ occupied: 34, capacity: 81 })).toBe("34 / 81");
    expect(fillText({ occupied: 1, capacity: null })).toBe("1 thing");
  });

  it("says where something sits", () => {
    const storage = { path: [{ name: "Freezer" }, { name: "Rack 3" }, { name: "Box 12" }] };
    expect(pathText(storage.path)).toBe("Freezer › Rack 3 › Box 12");
    expect(placeText({ storage, slot: { label: "C4" } })).toBe("Freezer › Rack 3 › Box 12 · C4");
    expect(placeText({ storage, slot: null })).toBe("Freezer › Rack 3 › Box 12");
  });

  it("labels the grid's edges as the storage writes its slots", () => {
    expect(axisLabels({ rows: 3, columns: 2, labelling: SlotLabelling.Alphanumeric })).toEqual({ rows: ["A", "B", "C"], columns: ["1", "2"] });
    expect(axisLabels({ rows: 28, columns: 1, labelling: SlotLabelling.Alphanumeric }).rows.slice(25)).toEqual(["Z", "AA", "AB"]);
    expect(axisLabels({ rows: 2, columns: 2, labelling: SlotLabelling.Coordinates })).toEqual({ rows: ["1", "2"], columns: ["1", "2"] });
  });

  it("takes no level for the first", () => {
    expect(sameSlot({ row: 1, column: 2 }, { row: 1, column: 2, level: 0 })).toBe(true);
    expect(sameSlot({ row: 1, column: 2, level: 1 }, { row: 1, column: 2 })).toBe(false);
    expect(sameSlot(null, { row: 0, column: 0 })).toBe(false);
  });
});
