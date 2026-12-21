import {describe, expect, it} from '@jest/globals';
import {
  cellFilters,
  describeCondition,
  EMPTY_QUERY,
  fitWidths,
  formatCell,
  isPlain,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  nextSort,
  rowsToCsv,
  viewOf,
  withFilter,
} from '../sheet';

const rows = [
  {label: 1, area: 12.5, kind: 'nucleus'},
  {label: 2, area: 3, kind: 'cell'},
  {label: 3, area: null, kind: 'Nucleus fragment'},
  {label: 4, area: 40, kind: 'cell'},
];

describe('the table sheet', () => {
  it('is plain until searched, filtered or sorted', () => {
    expect(isPlain(EMPTY_QUERY)).toBe(true);
    expect(isPlain({...EMPTY_QUERY, search: '  '})).toBe(true);
    expect(isPlain({...EMPTY_QUERY, search: 'x'})).toBe(false);
    expect(isPlain({...EMPTY_QUERY, sort: {column: 'area', descending: false}})).toBe(false);
  });

  it('writes cells as a sheet does', () => {
    expect(formatCell(null)).toBe('');
    expect(formatCell(7n)).toBe('7');
    expect(formatCell(0.1 + 0.2)).toBe('0.3');
    expect(formatCell({a: 1})).toBe('{"a":1}');
  });

  it('searches every column, case aside, then filters and sorts', () => {
    expect(viewOf(rows, {...EMPTY_QUERY, search: 'NUCLEUS'}).map(row => row.label)).toEqual([1, 3]);
    const filters = withFilter({}, 'kind', {column: 'kind', op: 'eq', value: 'cell'});
    expect(viewOf(rows, {search: '', filters, sort: {column: 'area', descending: true}}).map(row => row.label)).toEqual([4, 2]);
    expect(withFilter(filters, 'kind', null)).toEqual({});
  });

  it('cycles a sort ascending, descending, none', () => {
    const up = nextSort(null, 'area');
    expect(up).toEqual({column: 'area', descending: false});
    const down = nextSort(up, 'area');
    expect(down).toEqual({column: 'area', descending: true});
    expect(nextSort(down, 'area')).toBeNull();
    expect(nextSort(down, 'label')).toEqual({column: 'label', descending: false});
  });

  it('offers bounds only for a number, and the empty for a null', () => {
    expect(cellFilters('kind', 'cell').map(option => option.label)).toEqual(['Only cell', 'Without cell']);
    expect(cellFilters('area', 3).map(option => option.condition.op)).toEqual(['eq', 'ne', 'gte', 'lte']);
    expect(cellFilters('area', null).map(option => option.condition.op)).toEqual(['isNull', 'notNull']);
    expect(describeCondition({column: 'area', op: 'gte', value: 3})).toBe('area ≥ 3');
  });

  it('fits columns once, within bounds', () => {
    const widths = fitWidths(
      [
        {name: 'label', label: 'id'},
        {name: 'kind', label: 'kind'},
        {name: 'long', label: 'x'.repeat(80)},
      ],
      rows,
    );
    expect(widths.label).toBe(MIN_COLUMN_WIDTH);
    expect(widths.kind).toBeGreaterThan(MIN_COLUMN_WIDTH);
    expect(widths.long).toBe(MAX_COLUMN_WIDTH);
  });

  it('copies as CSV, quoting what needs it', () => {
    expect(rowsToCsv(['label', 'kind'], [{label: 1, kind: 'a, "b"'}])).toBe('label,kind\n1,"a, ""b"""');
  });
});
