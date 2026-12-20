import { describe, expect, it } from "@jest/globals";
import { formatValue } from "../formatValue";

describe("formatValue", () => {
  it("shows plain values as they are", () => {
    expect(formatValue("hello")).toBe("hello");
    expect(formatValue(3)).toBe("3");
    expect(formatValue([1, 2])).toBe("1, 2");
    expect(formatValue(null)).toBe("—");
  });

  it("sums up a dict without JSON outside debug mode", () => {
    expect(formatValue({ a: 1, b: "x" })).toBe("a: 1 · b: x");
    expect(formatValue({ a: 1, b: 2, c: 3, d: 4 })).toBe("a: 1 · b: 2 · c: 3 · +1");
    expect(formatValue({ nested: { x: 1 } })).toBe("1 field");
    expect(formatValue([{ x: 1 }, { x: 2 }])).toBe("2 items");
  });

  it("shows JSON in debug mode", () => {
    expect(formatValue({ a: 1 }, undefined, true)).toBe('{\n "a": 1\n}');
  });
});
