import type { ChannelNames, RecordedPosition } from './recordedGroups';

/**
 * How something was recorded is told about one channel at a time, as in
 * orkestrator (`recorded/channels.ts`); here the anchors follow it as well.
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

/** What is told about: every position of the picked channel, all of them where there is nothing to pick. */
export const ofChannel = (positions: readonly RecordedPosition<null>[], channel: number | null): readonly RecordedPosition<null>[] =>
  channel === null ? positions : positions.filter((position) => position.channel === channel);
