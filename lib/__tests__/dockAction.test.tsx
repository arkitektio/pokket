import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

let mockFocused: Record<string, boolean> = {};
const MockPage = React.createContext('');
jest.mock('expo-router', () => {
  const { useContext } = jest.requireActual<typeof import('react')>('react');
  return { useIsFocused: () => mockFocused[useContext(MockPage)] ?? false, usePathname: () => '/' };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mock, on purpose
const { useDockAction, useDockStore } = require('../dock') as typeof import('../dock');

function Form({ label, run }: { label: string; run: () => void }) {
  useDockAction({ label, run });
  return null;
}

const pages = (runs: Record<string, () => void>) => (
  <>
    {Object.entries(runs).map(([page, run]) => (
      <MockPage.Provider key={page} value={page}>
        <Form label={`Assign ${page}`} run={run} />
      </MockPage.Provider>
    ))}
  </>
);

describe("the dock's action", () => {
  it('is the mockFocused page’s, and leaves with it', () => {
    const below = jest.fn();
    const top = jest.fn();
    mockFocused = { below: true };
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(pages({ below }));
    });
    expect(useDockStore.getState().action?.label).toBe('Assign below');

    // A page pushed on top: the one below stays mounted, but loses focus.
    mockFocused = { below: false, top: true };
    act(() => tree.update(pages({ below, top })));
    expect(useDockStore.getState().action?.label).toBe('Assign top');
    useDockStore.getState().action?.run();
    expect(top).toHaveBeenCalled();
    expect(below).not.toHaveBeenCalled();

    // Back again: the top page goes, the one below has the dock again.
    mockFocused = { below: true };
    act(() => tree.update(pages({ below })));
    expect(useDockStore.getState().action?.label).toBe('Assign below');

    act(() => tree.unmount());
    expect(useDockStore.getState().action).toBeNull();
  });
});
