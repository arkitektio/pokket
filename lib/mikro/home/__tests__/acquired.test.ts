import { describe, expect, it } from '@jest/globals';
import { dayTitle, groupAcquired, inRange } from '../acquired';

const now = new Date(2026, 11, 21, 15, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();

describe('groupAcquired', () => {
  const items = [
    { id: 'a', acquisitionStart: at(21, 13), createdAt: at(21, 14) },
    { id: 'b', acquisitionStart: null, createdAt: at(21, 10) },
    { id: 'c', acquisitionStart: at(20, 17), createdAt: at(21, 9) },
    { id: 'd', acquisitionStart: at(1, 9), createdAt: at(1, 10) },
    { id: 'e', acquisitionStart: at(21, 14), createdAt: at(21, 14) },
  ];

  it('puts the newest acquisition first and groups the rest by day', () => {
    const { latest, days } = groupAcquired(items, 'all', now);
    expect(latest?.id).toBe('e');
    expect(days.map((day) => [day.title, day.items.map((item) => item.id)])).toEqual([
      ['Today', ['a', 'b']],
      ['Yesterday', ['c']],
      [dayTitle(new Date(2026, 11, 1), now), ['d']],
    ]);
  });

  it('keeps only what was acquired in the range', () => {
    expect(groupAcquired(items, 'today', now).days.flatMap((day) => day.items.map((item) => item.id))).toEqual(['a', 'b']);
    expect(groupAcquired(items, 'week', now).days).toHaveLength(2);
  });

  it('has nothing to show for an empty range', () => {
    expect(groupAcquired([], 'today', now)).toEqual({ latest: null, days: [] });
  });
});

describe('inRange', () => {
  it('counts the week as today and the six days before', () => {
    expect(inRange(new Date(2026, 11, 15, 0, 1), 'week', now)).toBe(true);
    expect(inRange(new Date(2026, 11, 14, 23, 59), 'week', now)).toBe(false);
  });
});
