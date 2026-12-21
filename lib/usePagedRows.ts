import * as React from "react";

type Row = { id: string };

/** What it needs of an Apollo query over a list paged by `pagination: { limit, offset }`. */
type PagedQuery = {
  data?: unknown;
  loading: boolean;
  refetch: () => Promise<unknown>;
  // Apollo types these by the query; here only the one field matters.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fetchMore: (options: any) => Promise<{ data?: any }>;
};

export const PAGE = 30;
const NONE: never[] = [];

/** `next`, then what is only in `before`: the first page fetched again, over the rows already scrolled past. */
export const overlay = <T extends Row>(next: readonly T[], before: readonly T[]): T[] => {
  const known = new Set(next.map((row) => row.id));
  return [...next, ...before.filter((row) => !known.has(row.id))];
};

/**
 * A list loaded a page at a time as it is scrolled. There is no total, so it
 * ends when a page comes back short.
 *
 * Something else may fetch the query again meanwhile (a task that starts, a
 * mail put in the trash, an entity edited): that asks for its first page
 * only, and replaces everything. The rows stay on screen then, and the rest
 * is fetched again behind them, so the list neither jumps nor stops there.
 *
 * `only`: a list of one page (a ranking). Key the caller by whatever else
 * changes the list (its view, a search).
 */
export function usePagedRows<T extends Row>(query: PagedQuery, field: string, { only = false }: { only?: boolean } = {}) {
  const { data, loading, refetch, fetchMore } = query;
  const rows = ((data as Record<string, T[]> | undefined)?.[field] ?? NONE) as T[];
  const [refreshing, setRefreshing] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [exhausted, setExhausted] = React.useState(false);
  const [moreFailed, setMoreFailed] = React.useState(false);
  /** The rows as they were at their longest; behind, while a refetch has cut them back to the first page. */
  const [full, setFull] = React.useState<T[]>(rows);
  const cut = rows.length === PAGE && full.length > PAGE && !refreshing;
  if (!cut && full !== rows) setFull(rows);

  const more = React.useCallback(
    async (offset: number, limit: number): Promise<number> => {
      const result = await fetchMore({
        variables: { pagination: { limit, offset } },
        updateQuery: (prev: Record<string, T[]>, { fetchMoreResult }: { fetchMoreResult?: Record<string, T[]> }) => ({
          ...prev,
          [field]: overlay(prev[field] ?? [], fetchMoreResult?.[field] ?? []),
        }),
      });
      return result.data?.[field]?.length ?? 0;
    },
    [fetchMore, field],
  );

  const missing = cut ? full.length - rows.length : 0;
  React.useEffect(() => {
    if (!missing) return;
    let current = true;
    more(rows.length, missing)
      .catch(() => undefined)
      .then(() => {
        // Its end is found again by scrolling: something may have been added.
        setExhausted(false);
        // Whatever came is the list now, if it is shorter too.
        if (current) setFull([]);
      });
    return () => {
      current = false;
    };
  }, [missing, rows.length, more]);

  const loadMore = async () => {
    if (only || loadingMore || loading || cut || rows.length < PAGE) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      if ((await more(rows.length, PAGE)) < PAGE) setExhausted(true);
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = async (also?: () => Promise<unknown>) => {
    setRefreshing(true);
    try {
      await Promise.all([refetch(), also?.()]);
      setExhausted(false);
      setMoreFailed(false);
    } catch {
      // The query's error shows on the page.
    } finally {
      setRefreshing(false);
    }
  };

  return {
    rows: cut ? overlay(rows, full) : rows,
    refreshing,
    onRefresh,
    loadingMore,
    /** The last page could not be loaded: `retry` is what a tap does. Scrolling does not try again by itself. */
    moreFailed,
    retry: () => void loadMore(),
    onEndReached: () => {
      if (!exhausted && !moreFailed) void loadMore();
    },
  };
}
