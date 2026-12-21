import { describe, expect, it } from "@jest/globals";
import { inspectCt } from "../ctScene";
import { CT_SPIRAL, MR_DWI, RIG_VOLTAGE_CLAMP } from "../fixtures";
import { inspectMr } from "../mrScene";
import { inspectRig } from "../rigScene";
import { deviceSections, fieldRows, rawJson } from "../inspection";

const value = (sections: ReturnType<typeof inspectRig>, label: string) =>
  sections.flatMap((section) => section.rows).find((row) => row.label === label)?.value;

describe("fieldRows", () => {
  it("lists every field, unrecorded ones as null", () => {
    const rows = fieldRows({
      __typename: "X",
      id: "1",
      nominalWavelength: "488 nm",
      power: null,
      enabled: true,
      resolution: [2048, 2048],
      pose: { position: { x: 1, y: 0, z: null }, orientation: { rx: 0, ry: 0, rz: 90 } },
    }, ["id"]);
    expect(rows).toEqual([
      { label: "nominal wavelength", value: "488 nm" },
      { label: "power", value: null },
      { label: "enabled", value: "yes" },
      { label: "resolution", value: "2048, 2048" },
      { label: "pose position", value: "x 1 · y 0" },
      { label: "pose orientation", value: "rx 0 · ry 0 · rz 90" },
    ]);
  });
});

describe("inspections", () => {
  it("cover every field of each record, recorded or not", () => {
    const rig = inspectRig(RIG_VOLTAGE_CLAMP);
    expect(value(rig, "holding potential")).toBe("-70 mV");
    expect(value(rig, "temperature")).toBe("34 °C (307.15 K)");
    expect(inspectRig({}).flatMap((section) => section.rows).every((row) => row.value === null)).toBe(true);

    const mr = inspectMr(MR_DWI);
    expect(value(mr, "b-value")).toBe("1000 s/mm²");
    expect(value(mr, "inversion time TI")).toBeNull();

    const ct = inspectCt(CT_SPIRAL);
    expect(value(ct, "tube voltage")).toBe("120 kV");
    expect(value(ct, "kernel")).toBe("STANDARD");
  });

  it("gives each device a section and drops __typename from the JSON", () => {
    const [device] = deviceSections([
      { kind: "coil", label: "Head 32", settings: [{ name: "channels", number: 32 }, { name: "tuned", flag: null }] },
    ]);
    expect(device.rows).toEqual([
      { label: "channels", value: "32" },
      { label: "tuned", value: null },
    ]);
    expect(rawJson({ __typename: "RigState", mode: "VOLTAGE_CLAMP" })).not.toContain("__typename");
  });
});
