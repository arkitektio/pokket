import { describe, expect, it } from '@jest/globals';
import { arrange, BAR_END, pageKindOf } from '../dockArrangement';

const e = (...keys: string[]) => keys.map((key) => ({ key }));
const keys = (items: { key: string }[]) => items.map((item) => item.key);

describe('dock arrangement', () => {
  it('names a page by its kind, not its object', () => {
    expect(pageKindOf('/mail/thread/42')).toBe('/mail/thread/:id');
    expect(pageKindOf('/mikro/protocols/perform/7?x=1')).toBe('/mikro/protocols/perform/:id');
    expect(pageKindOf('/team/members/3f2a-b')).toBe('/team/members/:id');
    expect(pageKindOf('/tasks')).toBe('/tasks');
  });

  it('keeps the page order until arranged', () => {
    const split = arrange(e('main', 'a', 'b', 'c'), undefined, 2);
    expect(keys(split.row)).toEqual(['main', 'a']);
    expect(keys(split.tray)).toEqual(['b', 'c']);
  });

  it('puts what is above the line in the row, in its order, and new ones in the tray', () => {
    const split = arrange(e('main', 'a', 'b', 'c', 'new'), ['c', 'a', BAR_END, 'main', 'b', 'gone'], 2);
    expect(keys(split.row)).toEqual(['c', 'a']);
    expect(keys(split.tray)).toEqual(['main', 'b', 'new']);
  });

  it('allows an empty row, and at most three in it', () => {
    expect(keys(arrange(e('a', 'b'), [BAR_END, 'b', 'a'], 2).row)).toEqual([]);
    expect(keys(arrange(e('a', 'b', 'c', 'd'), ['a', 'b', 'c', 'd', BAR_END], 2).row)).toEqual(['a', 'b', 'c']);
  });
});
