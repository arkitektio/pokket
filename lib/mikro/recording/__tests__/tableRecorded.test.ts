import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import { codeText, recordingCode } from "../codeLines";
import { wholePositions } from "../recordedGroups";
import { flameOf } from "../flame";
import { recordingAt, type RecordedLike } from "../recordingAt";
import { tableRecorded } from "../tableRecorded";
import { hold, loop, of, read, recording } from "../testing";
import { knownAxes } from "../turn";
/* eslint-enable import/first */

/** An event camera's table: a row per change, at the frame of the stimulus and the pixel it was. */
const EVENTS = tableRecorded({
  id: "7",
  coordinateSystem: {
    axes: ["t", "y", "x"].map((name) => ({ name, type: name === "t" ? ("TIME" as const) : ("SPACE" as const) })),
  },
  recordedWith: { elements: [
    { id: "laser", kind: "LASER", label: "488 nm" },
    { id: "camera", kind: "CAMERA", label: "Event camera" },
  ] },
  recording: recording(
    hold([of("LASER", "laser", { power: "5 milliwatt" }), of("CAMERA", "camera", { mode: "CHANGES" })], {}, [
      loop(["t"], [read("camera", { duration: "10 millisecond" })], { every: "20 millisecond" }),
    ]),
  ),
})!;

describe("a table's recording", () => {
  it("is read like a dataset's, without saying how many rows there are", () => {
    expect(EVENTS.axisNames).toEqual(["t", "y", "x"]);
    expect(wholePositions(EVENTS)).toEqual([{ reading: null, channel: null, at: {} }]);
    const readings = recordingAt(EVENTS, {});
    expect(readings).toHaveLength(1);
    // How long the whole of it took, nobody can say: no flame graph.
    const flame = (dataset: RecordedLike) => flameOf(recordingAt(dataset, {})[0].readout!.read, {}, knownAxes(dataset));
    expect(flame(EVENTS)).toBeNull();
    expect(flame({ ...EVENTS, shape: [10, 64, 64] })?.total).toBeCloseTo(0.2);
    const code = codeText(recordingCode(EVENTS, {}, readings));
    expect(code).toContain("loop");
    expect(code).not.toMatch(/9007199254740\d+/);
  });

  it("is nothing where nobody said how it was made", () => {
    expect(tableRecorded({ id: "7", coordinateSystem: { axes: [] }, recordedWith: null, recording: null })).toBeNull();
  });
});
