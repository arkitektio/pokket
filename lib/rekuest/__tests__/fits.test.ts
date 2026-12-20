import { describe, expect, it } from "@jest/globals";
import corpus from "./fits_corpus.json";
import { fitDecision, fitHolds, fitsImplementation } from "../fits";

/** The corpus states hardware as an agent reports it. */
const hardware = (raw: Record<string, unknown>) => ({
  cpuCount: raw.cpu_count as number | undefined,
  memoryMib: raw.memory_mib as number | undefined,
  gpus: (raw.gpus as { memory_mib?: number }[] | undefined)?.map((gpu) => ({ memoryMib: gpu.memory_mib })),
});

describe("the corpus shared with orkestrator and the server", () => {
  it.each(corpus.fits)("$formula", (row) => {
    expect(fitHolds(row.call, row.object as Record<string, unknown>, hardware(row.hardware as Record<string, unknown>))).toBe(row.expected);
  });
});

describe("an implementation's answer", () => {
  const fit = { port: "image", callJson: corpus.fits[0].call };
  const agent = { hardware: { memoryMib: 1 } };
  it("is unknown while the object is not described", () => {
    expect(fitsImplementation({ fits: [fit], agent }, {}).verdict).toBe("unknown");
  });
  it("is yes without limits", () => {
    expect(fitsImplementation({ fits: [], agent }, {}).verdict).toBe("yes");
  });
});

describe("where the run goes", () => {
  const refused = { port: "image", callJson: null, source: "too big" };
  it("is left to the server when nobody refuses", () => {
    expect(fitDecision([{ id: "1", verdict: "yes" }, { id: "2", verdict: "unknown" }])).toEqual({});
  });
  it("is one that fits when some refuse", () => {
    expect(fitDecision([{ id: "1", verdict: "no", refused }, { id: "2", verdict: "unknown" }, { id: "3", verdict: "yes" }])).toEqual({ pin: "3" });
  });
  it("is nowhere when all refuse, and says why", () => {
    expect(fitDecision([{ id: "1", verdict: "no", refused }])).toEqual({ refused });
  });
});
