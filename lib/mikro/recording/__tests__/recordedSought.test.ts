import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { ClaimKind, InstrumentElementKind } from "../../api/graphql";
import { decodeRecorded, encodeRecorded, isSound, readFilter, recordedLabel, SOUGHT, soughtKind, soughtRange, type RecordedSought } from "../recordedSought";
/* eslint-enable import/first */

const field = (kind: string, key: string) => soughtKind(kind)!.fields.find((one) => one.key === key)!;
const wavelength = field("LASER", "wavelength");
const duration = field("READ", "duration");
const aperture = field("OBJECTIVE", "numericalAperture");

const sted: RecordedSought = [
  { kind: "LASER", said: { wavelength: "561" } },
  { kind: "LASER", said: { role: "DEPLETION" } },
  { kind: "OBJECTIVE", said: { numericalAperture: "> 1.3" } },
  { kind: "PINHOLE", not: true, said: {} },
  { kind: "READ", said: { duration: "< 100" } },
];

describe("what was recorded, as it is looked for", () => {
  it("takes one number as about that much", () => {
    expect(soughtRange("561", wavelength)).toEqual({ min: "556 nm", max: "566 nm" });
    expect(soughtRange("1.4", aperture)).toEqual({ min: 1.386, max: 1.414 });
    // A scanner sold as 3 T is at 2.89 T.
    expect(soughtRange("3", field("MAGNET", "fieldStrength"))).toEqual({ min: "2.85 T", max: "3.15 T" });
    expect(soughtRange("0.561 um", wavelength)).toEqual({ min: "0.55539 µm", max: "0.56661 µm" });
  });

  it("takes an end or two, and a unit that is said once", () => {
    expect(soughtRange("> 1.3", aperture)).toEqual({ min: 1.3 });
    expect(soughtRange("<100", duration)).toEqual({ max: "100 ms" });
    expect(soughtRange("≤ 20us", duration)).toEqual({ max: "20 µs" });
    expect(soughtRange("550-570", wavelength)).toEqual({ min: "550 nm", max: "570 nm" });
    expect(soughtRange("5–10 us", duration)).toEqual({ min: "5 µs", max: "10 µs" });
    expect(soughtRange("-1 to -3", field("STATED", ClaimKind.Defocus))).toEqual({ min: "-3 µm", max: "-1 µm" });
  });

  it("refuses what is no number, or has a unit of something else", () => {
    expect(soughtRange("green", wavelength)).toBeNull();
    expect(soughtRange("5 mW", wavelength)).toBeNull();
    expect(soughtRange("5 to", duration)).toBeNull();
    expect(isSound("", wavelength)).toBe(true);
    expect(isSound("green", wavelength)).toBe(false);
  });

  it("asks the server for parts, what was not there, and how long it took", () => {
    expect(readFilter(sted)).toEqual({
      parts: [
        { kind: InstrumentElementKind.Laser, wavelength: { min: "556 nm", max: "566 nm" } },
        { kind: InstrumentElementKind.Laser, role: ["DEPLETION"] },
        { kind: InstrumentElementKind.Objective, numericalAperture: { min: 1.3 } },
      ],
      without: [{ kind: InstrumentElementKind.Pinhole }],
      duration: { max: "100 ms" },
    });
    expect(readFilter([{ kind: "STATED", said: { SEQUENCE: "tfl3d1", B_VALUE: "> 1000" } }])).toEqual({
      stated: [
        { kind: ClaimKind.Sequence, text: ["tfl3d1"] },
        { kind: ClaimKind.BValue, number: { min: "1000 s/mm**2" } },
      ],
    });
  });

  it("sends nothing where nothing was asked, and leaves out what cannot be read", () => {
    expect(readFilter([])).toBeUndefined();
    expect(readFilter([{ kind: "READ", said: {} }])).toBeUndefined();
    expect(readFilter([{ kind: "LASER", said: { wavelength: "green" } }])).toEqual({ parts: [{ kind: InstrumentElementKind.Laser }] });
  });

  it("says it in words", () => {
    expect(recordedLabel(sted)).toBe("Laser 561 nm · Laser depletion · Objective NA > 1.3 · no Pinhole · readout < 100 ms");
    expect(recordedLabel([])).toBe("Recorded with anything");
  });

  it("goes through the URL and back, and drops what does not parse", () => {
    expect(decodeRecorded(encodeRecorded(sted))).toEqual(sted);
    expect(encodeRecorded(sted.slice(0, 2))).toBe("LASER:wavelength=561,LASER:role=DEPLETION");
    expect(decodeRecorded("NOPE:x=1,LASER:nope=1:role=MADE_UP:wavelength=%E0,,!PINHOLE")).toEqual([
      { kind: "LASER", said: { wavelength: "%E0" } },
      { kind: "PINHOLE", not: true, said: {} },
    ]);
    expect(decodeRecorded(null)).toEqual([]);
  });

  it("reads each field's own example", () => {
    for (const { fields } of SOUGHT) for (const one of fields) for (const eg of one.eg?.split(" or ") ?? []) expect([one.key, isSound(eg, one)]).toEqual([one.key, true]);
  });
});
