import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { KnownBy } from "@/lib/mikro/api/graphql";
import cases from "../axisValue.fixtures.json";
import { valueAt, type AxisValueLike, type Extent } from "../axisValue";
import { convert, readQuantity, unitSymbol } from "../units";
/* eslint-enable import/first */

/**
 * `axisValue.fixtures.json` is what mikro's own `recordkit.values` answered for
 * these values and positions: the two readings must never part.
 */
describe("valueAt answers as the server does", () => {
  for (const { name, value, extent: covered, answers } of cases) {
    it(name, () => {
      const extent: Extent = Object.fromEntries(
        Object.entries(covered).map(([axis, [first, step, length]]) => [axis, { first, step, length }]),
      );
      for (const { at, scalar, needs, lookup, knownBy } of answers) {
        const position = at as Record<string, number>;
        const answer = valueAt(value as AxisValueLike, position, extent);
        const said = scalar as { number?: number; unit?: string | null } | null;
        if (said?.number !== undefined) {
          const got = answer.scalar as { number: number; unit: string | null };
          expect(got.number).toBeCloseTo(said.number, 9);
          expect(got.unit).toBe(said.unit);
        } else {
          expect(answer.scalar).toEqual(scalar);
        }
        expect([...answer.needs].sort()).toEqual([...needs].sort());
        expect(answer.lookup && { dataset: answer.lookup.dataset, at: answer.lookup.at }).toEqual(lookup);
        expect(answer.knownBy).toBe(knownBy);
      }
    });
  }

  it("makes a sum no surer than the least sure of its parts", () => {
    const mW = (knownBy: KnownBy, reason: string | null = null) =>
      ({ __typename: "ConstantValue", quantity: "1 milliwatt", knownBy, reason }) as const;
    const sum = (...values: AxisValueLike[]) => valueAt({ __typename: "SumValue", values }, {}, {});
    expect(sum(mW(KnownBy.Set), mW(KnownBy.Assumed, "a guess"), mW(KnownBy.Inferred, "a rate"))).toMatchObject({
      knownBy: "ASSUMED",
      reason: "a guess",
    });
    expect(sum(mW(KnownBy.Set), mW(KnownBy.Measured)).knownBy).toBeNull();
  });

  it("says nothing for a kind it does not know", () => {
    const value = { __typename: "SplineValue" } as unknown as AxisValueLike;
    expect(valueAt(value, {}, {}).scalar).toBeNull();
  });
});

describe("units", () => {
  it("are shown by their symbol, and as spelled when unknown", () => {
    expect(unitSymbol("milliwatt")).toBe("mW");
    expect(unitSymbol("degree_Celsius")).toBe("°C");
    expect(unitSymbol("milliwatt / centimeter ** 2")).toBe("mW/cm²");
    expect(unitSymbol("elementary_charge / angstrom ** 2 / second")).toBe("e⁻/Å²/s");
    expect(unitSymbol("kiloelectron_volt")).toBe("keV");
    expect(unitSymbol("furlong")).toBe("furlong");
  });

  it("convert only within what they measure", () => {
    expect(convert(1, "second", "millisecond")).toBe(1000);
    expect(convert(1, "second", "meter")).toBeNull();
    expect(convert(1, "furlong", "meter")).toBeNull();
    expect(convert(2, "degree_Celsius", "kelvin", true)).toBeNull();
    expect(convert(20, "degree_Celsius", "kelvin")).toBeCloseTo(293.15);
  });

  it("are read off a quantity", () => {
    expect(readQuantity("-2.5e-3 volt")).toEqual({ number: -0.0025, unit: "volt" });
    expect(readQuantity("0.5 dimensionless")).toEqual({ number: 0.5, unit: null });
  });
});
