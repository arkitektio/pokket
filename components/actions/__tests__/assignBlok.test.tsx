import {describe, expect, it, jest} from '@jest/globals';
import * as React from 'react';
import {act} from 'react-test-renderer';
import {shownTexts} from '@/components/blok/testing';
import {renderInSession} from '@/components/rekuest/testing';
import {ComponentContext, type ActionBlokFragment} from '@/lib/rekuest/api/graphql';
import type {FormPort} from '@/lib/ports/types';
import {ActionForm} from '../ActionForm';
import {AssignBlok} from '../AssignBlok';

// The form is no page here: its button is under it, not in the dock.
jest.mock('@/lib/dock', () => ({useDockAction: () => undefined}));
jest.mock('sonner-native', () => ({toast: {info: jest.fn(), error: jest.fn(), success: jest.fn()}}));
// Ships untranspiled JSX; `asChild` is never used by bloks.
jest.mock('@rn-primitives/slot', () => {
  const {Pressable, Text, View} = jest.requireActual<typeof import('react-native')>('react-native');
  return {Pressable, Text, View};
});

/**
 * An action's assign blok in its form: it reads the arguments as `args`,
 * places one with `<arg key />` as that port's own field, and starts the run
 * with `assign.start()`, which submits the form.
 */

const ports: FormPort[] = [
  {key: 'slide', kind: 'STRING', label: 'Slide', nullable: false},
  {key: 'count', kind: 'INT', label: 'How many', nullable: false},
];

const blok: ActionBlokFragment = {
  id: 'ab1',
  context: ComponentContext.Panel,
  blok: {
    id: 'b1',
    context: ComponentContext.Panel,
    heldByAction: true,
    componentTree: [
      {id: 'slide', component: 'Text', props: [{key: 'text', dynamic_value: {path: 'args.slide'}}]},
      {id: 'count', component: 'arg', props: [{key: 'key', static_value: 'count'}]},
      {
        id: 'go',
        component: 'Button',
        props: [
          {key: 'label', static_value: 'Stain it'},
          {key: 'onClick', util_call: {operation: 'assign.start', arguments: []}},
        ],
      },
    ],
    vocab: 2,
    catalogs: [],
    module: {id: 'mod', name: 'tasks'},
    resolvedLocals: [],
    demo: null,
    queries: [],
    subscriptions: [],
  },
};

describe("an action's assign blok", () => {
  it('reads the arguments, places one, and starts the run', async () => {
    const onSubmit = jest.fn(async (_args: Record<string, unknown>) => undefined);
    const renderer = await renderInSession(
      <ActionForm
        ports={ports}
        start={{slide: 'S1', count: 3}}
        submitLabel="Run"
        placed={new Set(['count'])}
        header={<AssignBlok actionBlok={blok} ports={ports} given={[]} self={null} />}
        onSubmit={onSubmit}
      />,
    );
    const shown = shownTexts(renderer.root);
    expect(shown).toContain('S1');
    // The placed argument is the blok's: drawn once, by its port's field.
    expect(shown.filter(text => text === 'How many')).toHaveLength(1);
    expect(shown).toContain('Slide');

    const [button] = renderer.root.findAll(node => typeof node.props.onPress === 'function' && shownTexts(node).includes('Stain it'));
    await act(async () => {
      button.props.onPress();
    });
    expect(onSubmit).toHaveBeenCalledWith({slide: 'S1', count: 3});
    act(() => renderer.unmount());
  });
});
