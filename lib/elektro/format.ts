import { humanize } from "../mikro/format";
import { formatMagnitude, formatQuantityText } from "./units";

/** Where each elektro object's page is. */
export const elektroRoute = {
  experiment: (id: string) => `/elektro/experiments/${id}`,
  neuronModel: (id: string) => `/elektro/neuronmodels/${id}`,
  modelCollection: (id: string) => `/elektro/modelcollections/${id}`,
  mechanism: (id: string) => `/elektro/mechanisms/${id}`,
  arrayDataset: (id: string) => `/elektro/arraydatasets/${id}`,
  file: (id: string) => `/elektro/files/${id}`,
};

/** A quantity as read, or nothing when there is none (`Fact` then leaves the line out). */
export const quantityText = (value: string | number | null | undefined): string | null =>
  value == null || value === "" ? null : formatQuantityText(value);

/** A bath temperature, in °C too when it is stored in kelvin: `310 K · 36.85 °C`. orkestrator's `temperatureText`. */
export const temperatureText = (value: string | null | undefined): string | null => {
  const shown = quantityText(value);
  if (!shown || !value || !/\bK\b|kelvin/.test(value)) return shown;
  const x = Number.parseFloat(value);
  if (!Number.isFinite(x)) return shown;
  return `${shown} · ${formatMagnitude(+(x - 273.15).toFixed(2))} °C`;
};

/** How a dataset was simulated: `NEURON · 500 ms at 0.025 ms`. */
export const simulationLabel = (
  simulation: { engine: string; duration: string; dt?: string | null } | null | undefined,
): string => {
  if (!simulation) return "";
  const run = simulation.dt
    ? `${formatQuantityText(simulation.duration)} at ${formatQuantityText(simulation.dt)}`
    : formatQuantityText(simulation.duration);
  return `${simulation.engine === "NEURON" ? "NEURON" : humanize(simulation.engine)} · ${run}`;
};

/** How many things, with the noun counted: `1 cell`, `3 sections`. */
export const countLabel = (n: number, noun: string, plural = `${noun}s`): string => `${n} ${n === 1 ? noun : plural}`;

/** A model's parts by count, for its facts: cells, sections, compartments, inputs. */
export const modelCounts = (config: {
  cells: readonly { biophysics: { compartments: readonly unknown[] }; topology: { sections: readonly unknown[] } }[];
  inputs: readonly unknown[];
}) => ({
  cells: config.cells.length,
  sections: config.cells.reduce((sum, cell) => sum + cell.topology.sections.length, 0),
  compartments: config.cells.reduce((sum, cell) => sum + cell.biophysics.compartments.length, 0),
  inputs: config.inputs.length,
});

/** A changed value of a comparison, short enough for a row. */
export const changeValue = (value: unknown): string => {
  if (value == null) return "—";
  if (typeof value === "string") return quantityText(value) ?? value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const json = JSON.stringify(value);
  return json.length > 60 ? `${json.slice(0, 57)}…` : json;
};
