import type { AxisType } from "@/lib/mikro/api/graphql";
import { ENDLESS } from "./axisValue";
import type { RecordedLike } from "./recordingAt";

/**
 * A table an instrument recorded, a row per event, as what a recording is read against.
 * Its axes are its coordinate columns, and its rows say where they are: nobody knows how
 * long an axis is. Null where nobody said how it was made.
 */
export const tableRecorded = (
  table: Pick<RecordedLike, "recordedWith" | "recording"> & {
    id: string;
    coordinateSystem: { axes: readonly { name: string; type: `${AxisType}` }[] };
  },
): RecordedLike | null => {
  if (!table.recordedWith && !table.recording) return null;
  const { axes } = table.coordinateSystem;
  return {
    axisNames: axes.map(({ name }) => name),
    shape: axes.map(() => ENDLESS),
    intrinsicSystem: { axes },
    recordedWith: table.recordedWith,
    recording: table.recording,
  };
};
