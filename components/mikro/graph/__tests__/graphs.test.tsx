import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { EntityGraphEdgeKind, type EntityGraphFragment, EntityGraphLineage, EntityGraphNodeKind, RoleDirection } from '@/lib/mikro/api/graphql';

jest.mock('sonner-native', () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
// Unfolding asks the server; here nothing is asked.
// The canvas moves on the UI thread, which jest has not: here it only holds the picture.
jest.mock('@/components/mikro/graph/GraphCanvas', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GraphCanvas: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('@/lib/mikro/media/useMediaUrl', () => ({ useMikroClient: () => ({ query: jest.fn() }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mocks, on purpose
const { RelationsGraph } = require('../RelationsGraph') as typeof import('../RelationsGraph');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mocks, on purpose
const { LineageGraph } = require('../LineageGraph') as typeof import('../LineageGraph');

type N = EntityGraphFragment['nodes'][number];
type E = EntityGraphFragment['edges'][number];
const kind = (label: string) => ({ id: label, key: label.toLowerCase(), label, category: 'SPECIMEN' }) as N['entityKind'];
const thing = (id: string, k = 'Slice'): N =>
  ({ key: `entity:${id}`, kind: EntityGraphNodeKind.Entity, id, name: id, depth: 0, hasMore: id === 'brain', coded: false, entityKind: kind(k), more: [] }) as N;
const event = (id: string, start: string): N =>
  ({ key: `event:${id}`, kind: EntityGraphNodeKind.Event, id, name: id, depth: 1, hasMore: false, coded: false, start, category: 'PROCEDURE', more: [] }) as N;

const slices = ['s1', 's2', 's3', 's4', 's5'];
const answer: EntityGraphFragment = {
  roots: ['entity:brain'],
  truncated: false,
  nodes: [thing('brain', 'Brain'), ...slices.map((s) => thing(s)), event('cut', '2026-01-02T10:00:00Z')],
  edges: [
    { key: 'in', kind: EntityGraphEdgeKind.Participates, source: 'entity:brain', target: 'event:cut', role: 'source', direction: RoleDirection.In } as E,
    ...slices.flatMap((s) => [
      { key: `p${s}`, kind: EntityGraphEdgeKind.Participates, source: `entity:${s}`, target: 'event:cut', role: 'slice', direction: RoleDirection.Out } as E,
      { key: `m${s}`, kind: EntityGraphEdgeKind.MadeFrom, source: `entity:${s}`, target: 'entity:brain', event: 'event:cut' } as E,
      { key: `w${s}`, kind: EntityGraphEdgeKind.PartOf, source: `entity:${s}`, target: 'entity:brain' } as E,
    ]),
  ],
} as EntityGraphFragment;

const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((node) => typeof node.type === 'string' && node.type === 'Text')
    .map((node) => [node.props.children].flat().join(''))
    .join(' | ');

describe('the entity graphs', () => {
  it('draws relations: the whole, its five slices as one stack', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<RelationsGraph answer={answer} />);
    });
    expect(texts(tree)).toContain('brain');
    expect(texts(tree)).toContain('5 × Slice');
  });

  it('draws the lineage: the brain, the cut and its slices', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<LineageGraph answer={answer} way={EntityGraphLineage.Both} />);
    });
    const all = texts(tree);
    expect(all).toContain('brain');
    expect(all).toContain('cut');
  });
});
