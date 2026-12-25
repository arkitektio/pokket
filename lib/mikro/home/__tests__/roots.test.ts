import { describe, expect, it, jest } from '@jest/globals';
import { ArrayDatasetSpec, InstrumentElementKind, LineageNodeKind, type HomeRootDetailsQuery, type HomeRootsQuery } from '@/lib/mikro/api/graphql';
import { cardsOf, detailVariables, homeRootFilter, joinPages, NO_FILTERS, rowsOf, type HomeCard } from '../roots';

jest.mock('@/lib/mikro/funcs', () => ({}));

const root = (kind: LineageNodeKind, rootId: string): HomeRootsQuery['roots'][number] => ({
  __typename: 'RootNode',
  key: `${kind}:${rootId}`,
  kind,
  rootId,
  name: `${kind} ${rootId}`,
  createdAt: '2026-12-21T10:00:00Z',
});
const tile = (id: string) => ({ __typename: 'ArrayDataset' as const, id, name: id, axisNames: ['y', 'x'], shape: [10, 20], latestSnapshot: null });

describe('a page of roots', () => {
  // A file and a dataset of the same id, which must not be taken for each other.
  const roots = [root(LineageNodeKind.File, '7'), root(LineageNodeKind.Dataset, '7'), root(LineageNodeKind.TableDataset, '9'), root(LineageNodeKind.Dataset, '8')];
  const details: HomeRootDetailsQuery = {
    files: [{ __typename: 'File', id: '7', size: 2_000_000, seriesCount: 40, derivedContainers: ['1', '2', '3'].map((id) => ({ __typename: 'DerivedContainer' as never, id, container: tile(id) })) }],
    arrayDatasets: [tile('7')],
    tableDatasets: [{ __typename: 'TableDataset', id: '9', axisNames: ['cell'] }],
  };

  it('asks each kind’s list for its own', () => {
    expect(detailVariables(roots)).toEqual({ files: ['7'], datasets: ['7', '8'], tables: ['9'], hasFiles: true, hasDatasets: true, hasTables: true });
    expect(detailVariables([])).toBeNull();
  });

  it('makes cards in the roots’ order, without one that did not come', () => {
    const cards = cardsOf(roots, details);
    expect(cards.map((card) => [card.key, card.tiles.length, card.hidden, card.detail])).toEqual([
      ['FILE:7', 3, 37, '40 images · 2.0 MB'],
      ['DATASET:7', 1, 0, 'y 10 × x 20'],
      ['TABLE_DATASET:9', 0, 0, 'cell'],
    ]);
  });
});

const card = (key: string, tiles = 1): HomeCard => ({ key, kind: LineageNodeKind.Dataset, id: key, name: key, createdAt: null, tiles: Array.from({ length: tiles }, (_, i) => tile(`${key}${i}`)), hidden: 0, detail: '' });

describe('the grid', () => {
  it('shows what two pages repeat once', () => {
    expect(joinPages([[card('a'), card('b')], [card('b'), card('c')]]).map((one) => one.key)).toEqual(['a', 'b', 'c']);
  });

  it('gives a file of several images its own row and leaves no gap before it', () => {
    const rows = rowsOf([card('a'), card('wide', 3), card('b'), card('c')]);
    expect(rows.map((row) => [row.wide, row.cards.map((one) => one.key)])).toEqual([
      [false, ['a', 'b']],
      [true, ['wide']],
      [false, ['c']],
    ]);
  });
});

describe('the filters', () => {
  const today = new Date(2026, 11, 21);

  it('ask nothing while untouched', () => {
    expect(homeRootFilter(NO_FILTERS, today)).toEqual({});
    expect(homeRootFilter({ ...NO_FILTERS, search: '  ' }, today)).toEqual({});
  });

  it('read a span against one time, never both', () => {
    const start = new Date(2026, 11, 15).toISOString();
    expect(homeRootFilter({ ...NO_FILTERS, span: 'week' }, today)).toEqual({ acquiredAfter: start });
    expect(homeRootFilter({ ...NO_FILTERS, span: 'week', time: 'created' }, today)).toEqual({ createdAfter: start });
  });

  it('say how it was recorded', () => {
    const read = { parts: [{ kind: InstrumentElementKind.Laser }] };
    expect(homeRootFilter(NO_FILTERS, today, read)).toEqual({ read });
  });

  it('say who, what and of what', () => {
    expect(homeRootFilter({ ...NO_FILTERS, user: { value: '62', label: 'Me' }, spec: ArrayDatasetSpec.Volume, specimen: { value: '3', label: 'Mouse' } }, today)).toEqual({
      owner: '62',
      spec: ['VOLUME'],
      about: { withinKinds: ['3'] },
    });
  });
});
