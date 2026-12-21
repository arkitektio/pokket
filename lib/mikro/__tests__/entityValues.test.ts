import { describe, expect, it, jest } from "@jest/globals";

import { BehaviourType, ParameterType } from "../api/graphql";
import {
  attributePatch,
  changedKeys,
  dateOf,
  dayOf,
  inlineEditable,
  mergeAttributes,
  nameEditable,
  parseRaw,
  rawOf,
  sheetEditable,
  valueText,
} from "../entityValues";

// The generated hooks load Apollo and toasts; only the enums are needed here.
jest.mock("@/lib/mikro/funcs", () => ({}));

const spec = (type: ParameterType, extra: object = {}) => ({ key: "x", type, ...extra });

describe("entity values", () => {
  it("reads numbers, with a decimal comma, within their range", () => {
    expect(parseRaw(spec(ParameterType.Float), "1,5")).toBe(1.5);
    expect(parseRaw(spec(ParameterType.Int), " 3 ")).toBe(3);
    expect(() => parseRaw(spec(ParameterType.Int), "3.5")).toThrow("whole number");
    expect(() => parseRaw(spec(ParameterType.Float), "abc")).toThrow("a number");
    expect(() => parseRaw(spec(ParameterType.Float, { min: 0 }), "-1")).toThrow("at least 0");
    expect(() => parseRaw(spec(ParameterType.Int, { max: 10 }), "11")).toThrow("at most 10");
  });

  it("takes a blank as removing it", () => {
    expect(parseRaw(spec(ParameterType.String), "  ")).toBeNull();
    expect(parseRaw(spec(ParameterType.Float), undefined)).toBeNull();
    expect(parseRaw(spec(ParameterType.Bool), undefined)).toBeNull();
  });

  it("reads flags, choices and days", () => {
    expect(parseRaw(spec(ParameterType.Bool), false)).toBe(false);
    expect(parseRaw(spec(ParameterType.Bool), "true")).toBe(true);
    const choices = [{ value: "m", label: "Male" }, { value: "f", label: "Female" }];
    expect(parseRaw(spec(ParameterType.Choice, { choices }), "f")).toBe("f");
    expect(() => parseRaw(spec(ParameterType.Choice, { choices }), "q")).toThrow("Male, Female");
    expect(parseRaw(spec(ParameterType.Date), "2026-12-21")).toBe("2026-12-21");
    expect(() => parseRaw(spec(ParameterType.Date), "tomorrow")).toThrow("a day");
  });

  it("reads peaks and stains as typed, and writes them back", () => {
    const peaks = spec(ParameterType.Peaks);
    expect(parseRaw(peaks, "495, 519")).toEqual({ excitation: 495, emission: 519 });
    expect(parseRaw(peaks, "519")).toEqual({ emission: 519 });
    expect(rawOf(peaks, { excitation: 495, emission: 519 })).toBe("495, 519");
    const stain = spec(ParameterType.Stain);
    expect(parseRaw(stain, "540; 0.65, 0.70, 0.29")).toEqual({ absorbance: 540, vector: [0.65, 0.7, 0.29] });
    expect(rawOf(stain, { absorbance: 540, vector: [0.65, 0.7, 0.29] })).toBe("540; 0.65, 0.7, 0.29");
    expect(() => parseRaw(stain, "red")).toThrow("a stain");
  });

  it("keeps days in the phone's own calendar", () => {
    const date = dateOf("2026-03-01");
    expect(date?.getDate()).toBe(1);
    expect(date?.getMonth()).toBe(2);
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(dateOf(12)).toBeNull();
  });

  it("sends only what changed, never a withheld key", () => {
    expect(attributePatch({ a: 1, b: "x", c: true }, { a: 1, b: null, c: false, d: 2 }, ["d"])).toEqual({ b: null, c: false });
    expect(attributePatch(null, { a: null })).toEqual({});
  });

  it("merges like the server: a null removes it", () => {
    expect(mergeAttributes({ a: 1, b: 2 }, { b: null, c: 3 })).toEqual({ a: 1, c: 3 });
  });

  it("shows flags and choices by their words", () => {
    expect(valueText(spec(ParameterType.Bool), true)).toBe("yes");
    expect(valueText(spec(ParameterType.Choice, { choices: [{ value: "m", label: "Male" }] }), "m")).toBe("Male");
    expect(valueText(spec(ParameterType.Float), 2.5)).toBe("2.5");
    expect(valueText(spec(ParameterType.String), "")).toBeNull();
  });

  it("knows what is set where", () => {
    expect(inlineEditable(spec(ParameterType.Peaks))).toBe(false);
    expect(inlineEditable(spec(ParameterType.Date))).toBe(true);
    expect(sheetEditable(spec(ParameterType.Peaks))).toBe(true);
    expect(sheetEditable(spec(ParameterType.Kinds))).toBe(false);
    expect(nameEditable([{ type: BehaviourType.Identifiable, pseudonymTemplate: "P-{n}" }])).toBe(false);
    expect(nameEditable([{ type: BehaviourType.Storable }])).toBe(true);
  });
});

describe("what an edit sends", () => {
  it("reads only the touched inputs", () => {
    expect(changedKeys({ a: "1", b: undefined, c: true }, { a: "1", b: "", c: false, d: "x" })).toEqual(["c", "d"]);
  });

  it("lets a person's kind be renamed only without a pseudonym", () => {
    expect(nameEditable([{ type: BehaviourType.Identifiable, pseudonymTemplate: "S-{n}" }])).toBe(false);
    expect(nameEditable([{ type: BehaviourType.Identifiable, pseudonymTemplate: null }])).toBe(true);
  });
});
