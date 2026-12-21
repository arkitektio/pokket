import { describe, expect, it, jest } from '@jest/globals';
import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

let mockPath = '/mikro/arraydatasets/1';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the mock, on purpose
const { usePageContext, usePageContextOf } = require('../pageContext') as typeof import('../pageContext');

function Page({ name, run }: { name: string; run: () => void }) {
  usePageContext({ kind: 'Dataset', title: name, actions: [{ key: 'go', label: `Go ${name}`, run }] });
  return null;
}

const seenBox: { current: ReturnType<typeof usePageContextOf> } = { current: null };
function Reader({ path }: { path: string }) {
  const context = usePageContextOf(path);
  React.useEffect(() => {
    seenBox.current = context;
  });
  return null;
}

describe("a page's context for search", () => {
  it('stays with the path it was opened at, and leaves with the page', () => {
    const first = jest.fn();
    const second = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<Page key="a" name="a" run={first} />);
    });

    // A page pushed over it: the path on show is now its own.
    mockPath = '/mikro/arraydatasets/2';
    act(() =>
      tree.update(
        <>
          <Page key="a" name="a" run={first} />
          <Page key="b" name="b" run={second} />
          <Reader path="/mikro/arraydatasets/1" />
        </>,
      ),
    );
    expect(seenBox.current?.title).toBe('a');
    seenBox.current?.actions[0]?.run?.();
    expect(first).toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    act(() => tree.update(<Reader path="/mikro/arraydatasets/2" />));
    expect(seenBox.current).toBeNull();
  });

  it('is still there after a second copy of the page is left', () => {
    mockPath = '/mikro/entities/1';
    const run = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<>{[<Page key="first" name="a" run={run} />]}</>);
    });
    act(() => tree.update(<>{[<Page key="first" name="a" run={run} />, <Page key="again" name="a" run={run} />, <Reader key="r" path="/mikro/entities/1" />]}</>));
    act(() => tree.update(<>{[<Page key="first" name="a" run={run} />, <Reader key="r" path="/mikro/entities/1" />]}</>));
    expect(seenBox.current?.title).toBe('a');
    act(() => tree.unmount());
  });
});
