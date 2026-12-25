import type { ChannelNames, RecordedGroup, RecordedPosition, shownAt } from './recordedGroups';

/**
 * A phone shows one channel at a time: what is only its own first, then what
 * holds in every channel, said once. orkestrator lists all of them side by side.
 */

export type Channel = { index: number; label: string | null };
type Pinned = { coordinates?: unknown };
type Named = { axis: string; names: ChannelNames } | null;

/** The axis channels are told apart along: the one with names, else the one a whole dataset is described along, else `c`. */
export const channelAxis = (named: Named, positions: readonly RecordedPosition<null>[] = []): string => {
  if (named) return named.axis;
  const [axis, ...more] = Object.keys(positions[0]?.at ?? {});
  return axis !== undefined && more.length === 0 ? axis : 'c';
};

const pinOf = ({ coordinates }: Pinned, axis: string): number | null => {
  const pin = (coordinates as Record<string, unknown> | null | undefined)?.[axis];
  return typeof pin === 'number' ? pin : null;
};

/** Whether an anchor is about this channel, or about all of them. */
export const isAbout = (anchor: Pinned, axis: string, channel: number | null): boolean => {
  const pin = pinOf(anchor, axis);
  return channel === null || pin === null || pin === channel;
};

/** The channels there is something to say about, by their place along the axis. */
export const channelsToPick = (positions: readonly RecordedPosition<null>[], anchors: readonly Pinned[], named: Named): Channel[] => {
  const axis = channelAxis(named, positions);
  const found = new Map<number, string | null>();
  for (const { channel, label } of positions) if (channel !== null) found.set(channel, label ?? null);
  for (const anchor of anchors) {
    const pin = pinOf(anchor, axis);
    if (pin !== null && !found.has(pin)) found.set(pin, named?.names.get(pin) ?? null);
  }
  return [...found].sort(([a], [b]) => a - b).map(([index, label]) => ({ index, label }));
};

/** Several boxes about one reading as one, its parts in the order the recording has them. */
const merged = (groups: readonly RecordedGroup<null>[], order: readonly string[]): RecordedGroup<null> => ({
  readings: groups[0].readings,
  channels: [],
  drawings: groups.flatMap(({ drawings }) => drawings),
  timing: groups.find(({ timing }) => timing)?.timing ?? null,
  reads: groups.flatMap(({ reads }) => reads),
  parts: groups.flatMap(({ parts }) => parts).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
  routines: groups.flatMap(({ routines }) => routines),
  stated: groups.flatMap(({ stated }) => stated),
  unused: groups.flatMap(({ unused }) => unused),
});

/**
 * The boxes of one channel, and those of every channel. What a few channels
 * have in common is said with each of them: a box per combination of channels
 * would leave one channel's story in pieces.
 */
export const boxesOf = (
  groups: readonly RecordedGroup<null>[],
  positions: readonly RecordedPosition<null>[],
  shown: readonly ReturnType<typeof shownAt>[],
  channel: number,
): { own: RecordedGroup<null>[]; shared: RecordedGroup<null>[] } => {
  const shared = groups.filter(({ channels }) => channels.length === 0);
  const own = groups.filter(({ channels }) => channels.some(({ index }) => index === channel));
  const readings = positions.flatMap((position, place) => (position.channel === channel ? (shown[place] ?? []) : []));
  // Several detectors, or several places, made this channel: one box would mix them up.
  if (readings.length !== 1 || own.length === 0) return { own: own.map((group) => ({ ...group, channels: [] })), shared };
  return { own: [merged(own, readings[0].answer.parts.map(({ id }) => id))], shared };
};
