import { describe, expect, it } from '@jest/globals';
import { type DockFilter, filterActive, filtersSignature } from '../dock';

const noop = () => {};
const options = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
];

describe('dock filters', () => {
  it('counts a choice as on once it leaves the unfiltered one', () => {
    expect(filterActive({ kind: 'one', key: 'r', label: 'R', options, value: 'all', onChange: noop })).toBe(false);
    expect(filterActive({ kind: 'one', key: 'r', label: 'R', options, value: 'today', onChange: noop })).toBe(true);
    expect(filterActive({ kind: 'one', key: 'r', label: 'R', options, value: 'all', idle: 'today', onChange: noop })).toBe(true);
  });

  it('counts toggles and sheets as on while they hold something', () => {
    expect(filterActive({ kind: 'many', key: 'm', label: 'M', options, values: [], onToggle: noop })).toBe(false);
    expect(filterActive({ kind: 'many', key: 'm', label: 'M', options, values: ['today'], onToggle: noop })).toBe(true);
    expect(filterActive({ kind: 'sheet', key: 's', label: 'S', value: null, onOpen: noop })).toBe(false);
    expect(filterActive({ kind: 'sheet', key: 's', label: 'S', value: 'Ada', onOpen: noop })).toBe(true);
  });

  it('stores them again only when what they say changes, not their functions', () => {
    const one = (value: string, onChange: () => void): DockFilter[] => [{ kind: 'one', key: 'r', label: 'R', options, value, onChange }];
    expect(filtersSignature(one('all', noop))).toBe(filtersSignature(one('all', () => {})));
    expect(filtersSignature(one('all', noop))).not.toBe(filtersSignature(one('today', noop)));
  });
});
