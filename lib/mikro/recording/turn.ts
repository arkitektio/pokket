import type { AxisType } from "@/lib/mikro/api/graphql";
import { covers, isLoop, up, type Placed } from "./blocks";

/** An axis of the dataset, how long it is, and of which kind: null where nobody loaded that. */
export type KnownAxis = { name: string; size: number; type: `${AxisType}` | null };

/** What a dataset says of its axes, in the order of its array. */
export const knownAxes = (dataset: {
  axisNames: readonly string[];
  shape: readonly number[];
  intrinsicSystem?: { axes: readonly { name: string; type: `${AxisType}` }[] } | null;
}): KnownAxis[] => {
  const types = new Map(dataset.intrinsicSystem?.axes.map(({ name, type }) => [name, type]));
  return dataset.axisNames.map((name, index) => ({
    name,
    size: dataset.shape[index] ?? 1,
    type: types.get(name) ?? null,
  }));
};

/** The loops around a read, the nearest first, and then all of what was recorded. */
export const turnsAround = (read: Placed): Placed[] => {
  const around = up(read);
  return around.filter((one, index) => isLoop(one) || index === around.length - 1);
};

/** One position along axes of one of these kinds. */
const ONE_OF: Partial<Record<`${AxisType}`, string>> = {
  CHANNEL: "channel",
  SPECTRUM: "wavelength",
  MICROTIME: "time bin",
};

/**
 * What one turn of a loop around a read made, in a word: a pixel, a line, a
 * frame. By the kinds of the axes the loop runs over, and how much of space the
 * read covers in one, never by what an axis is called. A loop over none of the
 * dataset's axes has a name of its own. Null where nothing repeats.
 */
export const turnName = (turn: Placed, read: Placed, axes: readonly KnownAxis[]): string | null => {
  if (!isLoop(turn)) return null;
  const { name } = turn.block;
  if (name != null) return name;
  const over = (turn.block.over ?? []).map((one) => one.axis);
  const steps = `step along ${over.join(", ")}`;
  const looped = over.map((axis) => axes.find((one) => one.name === axis)?.type ?? null);
  const [first] = looped;
  // Pulses and echoes of a reconstruction, and axes nobody gave a kind, only have a name.
  if (!first || looped.includes(null)) return steps;
  const alone = ONE_OF[first];
  if (alone && looped.every((type) => type === first)) return alone;
  const inSpace = looped.includes("SPACE");
  if (!inSpace && !looped.includes("TIME")) return steps;

  const around = up(read);
  const within = around.slice(0, around.indexOf(turn)).flatMap(({ block }) => (block.over ?? []).map((one) => one.axis));
  const made = new Set([
    ...[...(read.block.gives ?? []), ...within].flatMap((axis) => read.raw.get(axis)?.becomes ?? [axis]),
    ...(read.block.into ?? []).map((one) => one.axis),
  ]);
  const space = axes.filter(({ type, size }) => type === "SPACE" && size > 1);
  const covered = space.filter((one) => made.has(one.name)).length;
  if (covered > 2) return "volume";
  if (covered === 2) return inSpace ? "plane" : "frame";
  if (covered === 1) return "line";
  if (!inSpace) return "time point";
  return space.length > 2 ? "voxel" : "pixel";
};

/** Which channels these reads made, where that is more than one: "all 4 channels". */
export const channelsOf = (reads: readonly Placed[], axes: readonly KnownAxis[]): string | null => {
  const axis = axes.find(({ type }) => type === "CHANNEL");
  if (!axis) return null;
  const made = new Set(
    reads.flatMap((read) => {
      const { first, step, length } = covers(read)[axis.name] ?? { first: 0, step: 1, length: axis.size };
      return Array.from({ length }, (_, index) => first + step * index);
    }),
  );
  if (made.size < 2) return null;
  return made.size === axis.size ? `all ${made.size} channels` : `${made.size} channels`;
};
