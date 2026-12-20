import { describe, expect, it } from "@jest/globals";
import { formatQuantity, parseQuantity, quantityUnits } from "../quantity";

describe("a quantity", () => {
  it("offers the reference unit first when it is not proposed", () => {
    expect(quantityUnits(["s", "ms"], "ms")).toEqual(["s", "ms"]);
    expect(quantityUnits(["s"], "ms")).toEqual(["ms", "s"]);
    expect(quantityUnits(null, null)).toEqual([]);
  });
  it("is read from its wire string", () => {
    expect(parseQuantity("100 ms")).toEqual({ magnitude: "100", unit: "ms" });
    expect(parseQuantity("1,5 µm")).toEqual({ magnitude: "1.5", unit: "µm" });
    expect(parseQuantity("-2e3 nm / s")).toEqual({ magnitude: "-2e3", unit: "nm / s" });
    expect(parseQuantity(4, "s")).toEqual({ magnitude: "4", unit: "s" });
    expect(parseQuantity(null, "s")).toEqual({ magnitude: "", unit: "s" });
  });
  it("is written back, or nothing without a magnitude", () => {
    expect(formatQuantity({ magnitude: "100", unit: "ms" })).toBe("100 ms");
    expect(formatQuantity({ magnitude: "3", unit: "" })).toBe("3");
    expect(formatQuantity({ magnitude: " ", unit: "ms" })).toBeNull();
  });
});
