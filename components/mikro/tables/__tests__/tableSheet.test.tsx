import {describe, expect, it, jest} from '@jest/globals';
import * as React from 'react';
import {TextInput} from 'react-native';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {shownTexts} from '@/components/blok/testing';
import {ColumnRole, type BlokTableFragment} from '@/lib/mikro/api/graphql';
import type {TableReader} from '@/lib/mikro/tables/parquet';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {TableSheet} from '../TableSheet';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('sonner-native', () => ({toast: {info: jest.fn(), error: jest.fn(), success: jest.fn()}}));
jest.mock('expo-clipboard', () => ({setStringAsync: jest.fn(async () => true)}));

const column = (name: string, order: number, role = ColumnRole.Attribute) => ({
  __typename: 'Column' as const,
  id: name,
  name,
  longName: null,
  description: null,
  dtype: 'float64',
  role,
  unit: null,
  axisType: null,
  order,
});

const table = {
  __typename: 'TableDataset',
  id: 't1',
  name: 'nuclei',
  columns: [column('area', 1), column('label', 0, ColumnRole.Coordinate)],
  store: {__typename: 'ParquetStore', id: 's1', sizeBytes: 10},
} as unknown as BlokTableFragment;

const all = Array.from({length: 450}, (_, index) => ({label: index + 1, area: (index * 7) % 50}));

const reader: TableReader = {
  rowCount: async () => all.length,
  read: async ({rowStart = 0, rowEnd = all.length} = {}) => all.slice(rowStart, rowEnd),
};

/** A table dataset's rows as a sheet: header, row numbers, its cells, read a block at a time. */
describe('TableSheet', () => {
  it('shows its columns in order, the row count and the first rows', async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <SafeAreaProvider initialMetrics={{frame: {x: 0, y: 0, width: 390, height: 800}, insets: {top: 0, left: 0, right: 0, bottom: 0}}}>
          <TableSheet table={table} reader={reader} />
        </SafeAreaProvider>,
      );
    });
    await act(async () => undefined);
    const texts = shownTexts(renderer!.root);
    expect(texts.indexOf('label')).toBeLessThan(texts.indexOf('area'));
    expect(texts).toContain('450 rows · 2 of 2 columns');
    expect(texts).toContain('#');
    // Row 3: label 3, area 14.
    expect(texts).toContain('14');
    act(() => renderer!.unmount());
  });

  it('searches every column, reading the whole table once', async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        <SafeAreaProvider initialMetrics={{frame: {x: 0, y: 0, width: 390, height: 800}, insets: {top: 0, left: 0, right: 0, bottom: 0}}}>
          <TableSheet table={table} reader={reader} />
        </SafeAreaProvider>,
      );
    });
    const input = renderer!.root.findByType(TextInput);
    await act(async () => input.props.onChangeText('449'));
    await act(async () => new Promise(resolve => setTimeout(resolve, 350)));
    await act(async () => undefined);
    const texts = shownTexts(renderer!.root);
    expect(texts).toContain('1 of 450 rows');
    expect(texts).toContain('449');
    act(() => renderer!.unmount());
  });
});
