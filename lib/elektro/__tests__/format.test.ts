import { describe, expect, it } from "@jest/globals";
import { changeValue, countLabel, elektroRoute, modelCounts, quantityText, simulationLabel, temperatureText } from "../format";

describe("quantityText", () => {
  it("reads a stored quantity, and says nothing for none", () => {
    expect(quantityText("-70 millivolt")).toBe("−70 mV");
    expect(quantityText("35.4 ohm * centimeter")).toBe("35.4 Ω·cm");
    expect(quantityText(null)).toBeNull();
    expect(quantityText("")).toBeNull();
  });
});

describe("temperatureText", () => {
  it("adds °C to kelvin", () => {
    expect(temperatureText("310.15 K")).toBe("310.15 K · 37 °C");
    expect(temperatureText("309.15 kelvin")).toBe("309.15 K · 36 °C");
  });
  it("leaves other units alone", () => {
    expect(temperatureText("37 degC")).toBe("37 °C");
    expect(temperatureText(undefined)).toBeNull();
  });
});

describe("simulationLabel", () => {
  it("says the engine and the run", () => {
    expect(simulationLabel({ engine: "NEURON", duration: "500 ms", dt: "0.025 ms" })).toBe("NEURON · 500 ms at 0.025 ms");
    expect(simulationLabel({ engine: "JAXLEY", duration: "1 second", dt: null })).toBe("Jaxley · 1 s");
    expect(simulationLabel(null)).toBe("");
  });
});

describe("modelCounts", () => {
  it("adds up every cell's sections and compartments", () => {
    const cell = (sections: number, compartments: number) => ({
      biophysics: { compartments: Array.from({ length: compartments }) },
      topology: { sections: Array.from({ length: sections }) },
    });
    expect(modelCounts({ cells: [cell(3, 2), cell(5, 1)], inputs: [{}] })).toEqual({
      cells: 2,
      sections: 8,
      compartments: 3,
      inputs: 1,
    });
  });
});

describe("small labels", () => {
  it("counts", () => {
    expect(countLabel(1, "cell")).toBe("1 cell");
    expect(countLabel(4, "section")).toBe("4 sections");
  });
  it("shortens a changed value", () => {
    expect(changeValue(null)).toBe("—");
    expect(changeValue(3)).toBe("3");
    expect(changeValue("-65 mV")).toBe("−65 mV");
    expect(changeValue({ a: "x".repeat(80) }).endsWith("…")).toBe(true);
  });
  it("routes to a page", () => {
    expect(elektroRoute.neuronModel("12")).toBe("/elektro/neuronmodels/12");
  });
});
