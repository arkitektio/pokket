import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { relative } from '../relative';

const HOUR = 36e5;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();

describe('relative, on an engine without Intl.RelativeTimeFormat (Hermes)', () => {
  const kept = Intl.RelativeTimeFormat;
  beforeAll(() => {
    (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat = undefined;
  });
  afterAll(() => {
    (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat = kept;
  });

  it('says how long ago, or in how long', () => {
    expect(relative(at(-3 * 24 * HOUR))).toBe('3 days ago');
    expect(relative(at(-HOUR))).toBe('1 hour ago');
    expect(relative(at(2 * HOUR + 1000))).toBe('in 2 hours');
    expect(relative(at(-1000))).toBe('just now');
    expect(relative(null)).toBe('');
  });
});
