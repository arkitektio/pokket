import type { RecordedPosition } from './recordedGroups';

/** How something was recorded is told about one channel at a time, as in orkestrator (`recorded/channels.ts`). */

export type Channel = { index: number; label: string | null };

/** The channels there is something to say about, by their place along the axis. */
export const channelsToPick = (positions: readonly RecordedPosition<null>[]): Channel[] => {
  const found = new Map<number, string | null>();
  for (const { channel, label } of positions) if (channel !== null) found.set(channel, label ?? null);
  return [...found].sort(([a], [b]) => a - b).map(([index, label]) => ({ index, label }));
};

/** What is told about: every position of the picked channel, all of them where there is nothing to pick. */
export const ofChannel = (positions: readonly RecordedPosition<null>[], channel: number | null): readonly RecordedPosition<null>[] =>
  channel === null ? positions : positions.filter((position) => position.channel === channel);
