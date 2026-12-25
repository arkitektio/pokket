import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

type Run = (target: { implementation: string }, args: Record<string, unknown>) => Promise<{ id: string }>;
const mockRun = jest.fn<Run>(async () => ({ id: '7' }));
const mockShow = jest.fn();
jest.mock('@/lib/rekuest/api/graphql', () => ({ useRouteForecastQuery: jest.fn() }));
jest.mock('@/lib/rekuest/assign/useAssignAction', () => ({ useAssign: () => ({ run: mockRun, assigning: false }) }));
jest.mock('@/lib/navigation', () => ({ showDetail: (href: string) => mockShow(href) }));
jest.mock('@rn-primitives/slot', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Pressable, Text, View };
});

/* eslint-disable import/first */
import { RouteForecast, type ForecastRoute } from '@/components/actions/RouteForecast';
/* eslint-enable import/first */

const route = (more: Partial<ForecastRoute>): ForecastRoute => ({
  key: 'load',
  mover: 'arm',
  source: 'hotel',
  target: 'stage',
  multi: false,
  missing: false,
  total: 1,
  usable: 1,
  unmet: [],
  teach: [],
  ...more,
});

const draw = async (routes: ForecastRoute[]) => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(<RouteForecast routes={routes} />);
  });
  return renderer;
};

describe('the forecast of a workflow’s routes', () => {
  it('says nothing where every route is usable', async () => {
    expect((await draw([route({})])).toJSON()).toBeNull();
  });

  it('says what is missing, and has the mover taught', async () => {
    const teach = { mover: 'arm', implementation: '3', port: 'pair', fromSlot: '10', toSlot: '11', source: 'hotel A', target: 'stage 1' };
    const renderer = await draw([route({ missing: true, usable: 0, unmet: ['nobody taught it', 'b'], teach: [teach] })]);
    expect(JSON.stringify(renderer.toJSON())).toContain('load (arm: hotel → stage) is not set up: nobody taught it (+1 more)');
    const button = renderer.root.findAll((node) => node.props.accessibilityRole === 'button' && !!node.props.onPress)[0];
    await act(async () => button.props.onPress());
    expect(mockRun).toHaveBeenCalledWith({ implementation: '3' }, { pair: { from_slot: '10', to_slot: '11', source: 'hotel A', target: 'stage 1' } });
    expect(mockShow).toHaveBeenCalledWith('/tasks/7');
  });
});
