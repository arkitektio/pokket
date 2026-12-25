import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { FlatList, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

type Asked = { offset: number; filters: Record<string, unknown> };
const mockAsked: Asked[] = [];
let mockTotal = 30;

const mockClient = {
  readQuery: () => null,
  query: async ({ variables }: { variables: { pagination?: { offset: number; limit: number }; filters?: Record<string, unknown>; datasets?: string[] } }) => {
    if (variables.pagination) {
      const { offset, limit } = variables.pagination;
      mockAsked.push({ offset, filters: variables.filters ?? {} });
      const ids = Array.from({ length: Math.max(0, Math.min(limit, mockTotal - offset)) }, (_, i) => String(offset + i));
      return { data: { roots: ids.map((id) => ({ key: `DATASET:${id}`, kind: 'DATASET', rootId: id, name: `image ${id}`, createdAt: null })) } };
    }
    return { data: { arrayDatasets: (variables.datasets ?? []).map((id) => ({ __typename: 'ArrayDataset', id, name: id, axisNames: [], shape: [1], latestSnapshot: null })) } };
  },
};

jest.mock('@/lib/mikro/media/useMediaUrl', () => ({ useMikroClient: () => mockClient, useMediaUrl: () => null }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});
jest.mock('@/lib/navigation', () => ({ showDetail: jest.fn(), showPage: jest.fn() }));
type Tray = { key: string; onOpen?: () => void }[];
let mockTray: Tray = [];
jest.mock('@/lib/dock', () => ({
  useDockFilters: (filters: Tray | null) => {
    mockTray = filters ?? [];
  },
}));
jest.mock('@/components/bank/PickerSheet', () => ({
  PickerSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
  PickerRow: () => null,
}));
jest.mock('@/lib/theme/BrandProvider', () => ({ useThemeColors: () => ({}) }));
jest.mock('@/components/navigation/DockSpacer', () => ({ DockSpacer: () => null }));
jest.mock('@/components/navigation/ModuleHome', () => ({ HomeEmpty: () => null, HomeError: () => null, HomeSectionHeading: () => null }));
jest.mock('@/components/calendar/FilterSheet', () => ({ FilterSheet: () => null }));
jest.mock('@/components/mikro/SnapshotImage', () => ({ SnapshotImage: () => null }));
jest.mock('@/lib/mikro/funcs', () => ({}));
jest.mock('@/lib/lok/api/graphql', () => ({}));
jest.mock('@/lib/mikro/api/graphql', () => ({
  ...jest.requireActual<object>('@/lib/mikro/api/graphql'),
  useMikroHomeQuery: () => ({ data: { pinned: [] } }),
}));

/* eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mocks, on purpose */
const { RecentData } = require('../RecentData') as typeof import('../RecentData');

const settle = (ms = 0) => act(async () => new Promise<void>((done) => setTimeout(done, ms)));
let open: ReactTestRenderer | null = null;
const show = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<RecentData header={null} shown />);
  });
  open = tree;
  await settle();
  return tree;
};
const list = (tree: ReactTestRenderer) => tree.root.findByType(FlatList).props;
const shown = (tree: ReactTestRenderer) => (list(tree).data as { cards: unknown[] }[]).reduce((sum, row) => sum + row.cards.length, 0);

describe('Mikro’s home', () => {
  beforeEach(() => {
    mockAsked.length = 0;
    mockTotal = 30;
  });

  // Its clock waits for midnight: left up, the run would too.
  afterEach(() => {
    act(() => open?.unmount());
  });

  it('asks for twelve, and for the next twelve only when scrolled to the end', async () => {
    const tree = await show();
    expect(mockAsked).toEqual([{ offset: 0, filters: {} }]);
    expect(shown(tree)).toBe(12);
    // Twice, as a list does: one page is asked for.
    await act(async () => {
      list(tree).onEndReached({ distanceFromEnd: 0 });
      list(tree).onEndReached({ distanceFromEnd: 0 });
    });
    await settle();
    expect(mockAsked.map((one) => one.offset)).toEqual([0, 12]);
    expect(shown(tree)).toBe(24);
  });

  it('stops at the end', async () => {
    mockTotal = 12 + 5;
    const tree = await show();
    for (let i = 0; i < 3; i++) {
      await act(async () => list(tree).onEndReached({ distanceFromEnd: 0 }));
      await settle();
    }
    expect(shown(tree)).toBe(17);
    expect(mockAsked.map((one) => one.offset)).toEqual([0, 12]);
  });

  it('starts over at the first page for a name', async () => {
    const tree = await show();
    await act(async () => tree.root.findByType(TextInput).props.onChangeText('brain'));
    await settle(450);
    expect(mockAsked).toEqual([
      { offset: 0, filters: {} },
      { offset: 0, filters: { search: 'brain' } },
    ]);
    expect(shown(tree)).toBe(12);
  });

  it('asks how it was recorded once the sheet closes', async () => {
    const tree = await show();
    await act(async () => mockTray.find((one) => one.key === 'recorded')?.onOpen?.());
    const { PickerRow, PickerSheet } = jest.requireMock<Record<'PickerRow' | 'PickerSheet', React.ComponentType<any>>>('@/components/bank/PickerSheet');
    await act(async () => tree.root.findAllByType(PickerRow).find((row) => row.props.title === 'Laser')?.props.onPress());
    expect(mockAsked).toHaveLength(1);
    await act(async () => tree.root.findAllByType(PickerSheet).find((sheet) => sheet.props.visible)?.props.onClose());
    await settle();
    expect(mockAsked.slice(1)).toEqual([{ offset: 0, filters: { read: { parts: [{ kind: 'LASER' }] } } }]);
  });
});
