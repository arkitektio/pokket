/**
 * The Mikro home's feed: datasets by the day they were acquired, newest
 * first. A dataset without an acquisition time counts from when it was made.
 */

export type AcquiredRange = 'all' | 'today' | 'week';

export type Acquired = { acquisitionStart?: string | null; createdAt: string };

export type AcquiredDay<T> = { key: string; title: string; items: T[] };

/** When a dataset was acquired, or made if nothing recorded the acquisition. */
export const acquiredAt = (item: Acquired): Date => new Date(item.acquisitionStart ?? item.createdAt);

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** "Today", "Yesterday", a weekday within the week, then the date. */
export function dayTitle(date: Date, now: Date): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** The clock time of an acquisition, "13:40". */
export const timeLabel = (date: Date) => date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export function inRange(date: Date, range: AcquiredRange, now: Date): boolean {
  if (range === 'all') return true;
  const start = startOfDay(now);
  if (range === 'week') start.setDate(start.getDate() - 6);
  return date.getTime() >= start.getTime();
}

/**
 * The newest dataset on its own, whatever the range, then the rest that fall
 * in the range, grouped by day, newest first.
 */
export function groupAcquired<T extends Acquired>(
  items: T[],
  range: AcquiredRange,
  now: Date,
): { latest: T | null; days: AcquiredDay<T>[] } {
  const sorted = [...items].sort((a, b) => acquiredAt(b).getTime() - acquiredAt(a).getTime());
  const [latest = null, ...rest] = sorted;
  const days: AcquiredDay<T>[] = [];
  for (const item of rest) {
    const date = acquiredAt(item);
    if (!inRange(date, range, now)) continue;
    const key = dayKey(date);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(item);
    else days.push({ key, title: dayTitle(date, now), items: [item] });
  }
  return { latest, days };
}
