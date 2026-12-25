import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { channelLight } from "../channelLight";
import { lightText } from "../channelName";
import { CONFOCAL } from "../recorded.fixtures";
import { valuesText } from "../../valuesText";

describe("what a channel is called where nobody has to type it", () => {
  it("is the light it was recorded with", () => {
    expect(lightText(channelLight(CONFOCAL, 0))).toBe("405 nm → 425–475 nm");
    expect(lightText(channelLight(CONFOCAL, 1))).toBe("561 nm → 575–625 nm");
    expect(lightText(channelLight(null, 0))).toBeNull();
  });

  it("is what its values are of, of the channel that is picked", () => {
    const maps = [
      { coordinates: { c: 0 }, meaning: { quantity: "DISTANCE", unit: "µm" } },
      { coordinates: { c: 1 }, meaning: null },
    ];
    expect(valuesText(maps, [{ axis: "c", value: 0 }])).toBe("Distance, µm");
    expect(valuesText(maps, [{ axis: "c", value: 1 }])).toBeNull();
    expect(valuesText(maps, [])).toBeNull();
  });
});
