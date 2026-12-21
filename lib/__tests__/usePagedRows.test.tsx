import { describe, expect, it } from '@jest/globals';
import * as React from 'react';
import { act, create } from 'react-test-renderer';
import { PAGE, usePagedRows } from '../usePagedRows';

type Row = { id: string };
const server = (count: number) => Array.from({ length: count }, (_, i): Row => ({ id: String(i) }));

/** A query over `all`, as Apollo behaves: pages merge by `updateQuery`, a refetch replaces it all by the first page. */
const setup = (count: number) => {
  let all = server(count);
  let fail = false;
  let paged!: ReturnType<typeof usePagedRows<Row>>;
  let setData!: (data: { rows: Row[] }) => void;
  const asked: { offset: number; limit: number }[] = [];
  function List() {
    const [data, set] = React.useState({ rows: all.slice(0, PAGE) });
    const latest = React.useRef(data);
    const store = React.useCallback((next: { rows: Row[] }) => {
      latest.current = next;
      set(next);
    }, []);
    const fetchMore = React.useCallback(
      async ({ variables, updateQuery }: { variables: { pagination: { offset: number; limit: number } }; updateQuery: (prev: unknown, next: unknown) => unknown }) => {
        const { offset, limit } = variables.pagination;
        asked.push({ offset, limit });
        if (fail) throw new Error('offline');
        const more = { rows: all.slice(offset, offset + limit) };
        store(updateQuery(latest.current, { fetchMoreResult: more }) as { rows: Row[] });
        return { data: more };
      },
      [store],
    );
    const seen = usePagedRows<Row>({ data, loading: false, refetch: async () => store({ rows: all.slice(0, PAGE) }), fetchMore }, 'rows');
    React.useEffect(() => {
      paged = seen;
      setData = store;
    });
    return null;
  }
  act(() => void create(<List />));
  return {
    rows: () => paged.rows.length,
    paged: () => paged,
    asked,
    end: () => act(async () => paged.onEndReached()),
    /** Something else asks for the query again: its first page only. */
    refetched: () => act(async () => setData({ rows: all.slice(0, PAGE) })),
    grow: (n: number) => (all = server(n)),
    offline: (value: boolean) => (fail = value),
  };
};

describe('a list paged as it is scrolled', () => {
  it('ends when a page comes back short', async () => {
    const list = setup(70);
    await list.end();
    await list.end();
    expect(list.rows()).toBe(70);
    await list.end();
    expect(list.asked).toHaveLength(2);
  });

  it('keeps its length when the query is fetched again, and goes on after', async () => {
    const list = setup(70);
    await list.end();
    await list.end();
    list.grow(75);
    await list.refetched();
    expect(list.rows()).toBe(70);
    expect(list.asked.at(-1)).toEqual({ offset: PAGE, limit: 40 });
    await list.end();
    expect(list.rows()).toBe(75);
  });

  it('says a page that could not be loaded, and gets it when asked again', async () => {
    const list = setup(70);
    list.offline(true);
    await list.end();
    expect(list.paged().moreFailed).toBe(true);
    await list.end();
    expect(list.asked).toHaveLength(1);
    list.offline(false);
    await act(async () => list.paged().retry());
    expect(list.paged().moreFailed).toBe(false);
    expect(list.rows()).toBe(60);
  });
});
