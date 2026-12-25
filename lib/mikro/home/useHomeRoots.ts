import {
  HomeRootDetailsDocument,
  HomeRootsDocument,
  type HomeRootDetailsQuery,
  type HomeRootDetailsQueryVariables,
  type HomeRootsQuery,
  type HomeRootsQueryVariables,
  type MeasuredRootFilter,
} from '@/lib/mikro/api/graphql';
import { useMikroClient } from '@/lib/mikro/media/useMediaUrl';
import type { ApolloClient } from '@apollo/client';
import { useFocusEffect } from 'expo-router';
import * as React from 'react';
import { cardsOf, detailVariables, HOME_PAGE, joinPages, type HomeCard } from './roots';

type Page = { cards: HomeCard[]; /** It came back full: another may follow. */ full: boolean };

const rootVariables = (filters: MeasuredRootFilter, offset: number): HomeRootsQueryVariables => ({
  pagination: { offset, limit: HOME_PAGE },
  filters,
});

/** One page from the server: its roots, then what their cards show. */
async function fetchPage(client: ApolloClient<any>, filters: MeasuredRootFilter, offset: number): Promise<Page> {
  const { data } = await client.query<HomeRootsQuery, HomeRootsQueryVariables>({
    query: HomeRootsDocument,
    variables: rootVariables(filters, offset),
    fetchPolicy: 'network-only',
  });
  const variables = detailVariables(data.roots);
  const details = variables
    ? await client.query<HomeRootDetailsQuery, HomeRootDetailsQueryVariables>({ query: HomeRootDetailsDocument, variables, fetchPolicy: 'network-only' })
    : null;
  return { cards: cardsOf(data.roots, details?.data), full: data.roots.length === HOME_PAGE };
}

/** The first page as it was last seen, so coming back shows it at once. */
function seenPage(client: ApolloClient<any>, filters: MeasuredRootFilter): Page | null {
  const roots = client.readQuery<HomeRootsQuery, HomeRootsQueryVariables>({ query: HomeRootsDocument, variables: rootVariables(filters, 0) })?.roots;
  if (!roots) return null;
  const variables = detailVariables(roots);
  const details = variables && client.readQuery<HomeRootDetailsQuery, HomeRootDetailsQueryVariables>({ query: HomeRootDetailsDocument, variables });
  if (variables && !details) return null;
  return { cards: cardsOf(roots, details), full: roots.length === HOME_PAGE };
}

type State = {
  /** The filters the pages are of; behind, while new ones load. */
  of: string;
  pages: Page[];
  /** Where the next page starts. */
  next: number;
  busy: 'first' | 'more' | null;
  error: Error | null;
  moreFailed: boolean;
};

/** Back on the page after this long, it asks again. */
const STALE_MS = 30_000;

/**
 * Mikro's recent data, twelve at a time as it is scrolled. While new filters
 * load, what is there stays rather than blinking out.
 */
export function useHomeRoots(filters: MeasuredRootFilter) {
  const client = useMikroClient();
  const key = JSON.stringify(filters);
  const [state, setState] = React.useState<State>(() => {
    const seen = seenPage(client, filters);
    return { of: key, pages: seen ? [seen] : [], next: HOME_PAGE, busy: 'first', error: null, moreFailed: false };
  });
  const [refreshing, setRefreshing] = React.useState(false);
  /** Which first page was asked for last: what any before it bring is dropped. */
  const turn = React.useRef(0);
  const loaded = React.useRef({ of: '', at: 0 });
  const asking = React.useRef(false);

  const first = React.useCallback(
    async (keep: boolean) => {
      const mine = ++turn.current;
      asking.current = false;
      setState((was) => ({ ...was, busy: 'first', error: null, moreFailed: false }));
      try {
        const page = await fetchPage(client, JSON.parse(key) as MeasuredRootFilter, 0);
        if (mine !== turn.current) return;
        loaded.current = { of: key, at: Date.now() };
        setState((was) => {
          // Asked again behind the rows scrolled past: the new ones go on top of them.
          const under = keep && was.of === key && was.pages.length > 1;
          const old = { cards: joinPages(was.pages.map((one) => one.cards)), full: !!was.pages[was.pages.length - 1]?.full };
          return { of: key, pages: under ? [page, old] : [page], next: under ? was.next : HOME_PAGE, busy: null, error: null, moreFailed: false };
        });
      } catch (error) {
        if (mine === turn.current) setState((was) => ({ ...was, busy: null, error: error as Error }));
      }
    },
    [client, key],
  );

  // On the way in, on the way back after a while, and whenever the filters change.
  useFocusEffect(
    React.useCallback(() => {
      const same = loaded.current.of === key;
      if (!same || Date.now() - loaded.current.at > STALE_MS) void first(same);
    }, [first, key]),
  );

  const cards = React.useMemo(() => joinPages(state.pages.map((page) => page.cards)), [state.pages]);
  const last = state.pages[state.pages.length - 1];
  const hasMore = state.of === key && !!last?.full;

  const more = async () => {
    if (asking.current || state.busy || !hasMore) return;
    asking.current = true;
    const mine = turn.current;
    setState((was) => ({ ...was, busy: 'more', moreFailed: false }));
    try {
      const page = await fetchPage(client, JSON.parse(key) as MeasuredRootFilter, state.next);
      if (mine === turn.current) setState((was) => ({ ...was, pages: [...was.pages, page], next: was.next + HOME_PAGE, busy: null }));
    } catch {
      if (mine === turn.current) setState((was) => ({ ...was, busy: null, moreFailed: true }));
    } finally {
      if (mine === turn.current) asking.current = false;
    }
  };

  return {
    cards,
    /** Nothing is known of these filters yet: what is shown is the last ones'. */
    settling: state.of !== key,
    loading: state.busy === 'first' && !cards.length,
    loadingMore: state.busy === 'more',
    moreFailed: state.moreFailed,
    error: state.error,
    refreshing,
    refresh: async () => {
      setRefreshing(true);
      await first(false);
      setRefreshing(false);
    },
    retry: () => void (state.pages.length ? more() : first(false)),
    onEndReached: () => {
      if (!state.moreFailed) void more();
    },
  };
}
