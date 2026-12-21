import { PagedFooter } from '@/components/ui/paged-footer';
import { PAGE, usePagedRows } from '@/lib/usePagedRows';
import { Text } from '@/components/ui/text';
import { useQuery as useMikroQuery } from '@/lib/mikro/funcs';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import type { DocumentNode } from 'graphql';
import * as React from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { MikroEmptyState, MikroLoadingState } from './states';

type Props<T> = {
  /** One of mikro's list queries: `($filters, $pagination, $ordering)`. */
  document: DocumentNode;
  /** The field of the result that holds the rows. */
  field: string;
  filters?: Record<string, unknown>;
  ordering?: Record<string, 'ASC' | 'DESC'>[];
  renderItem: (item: T) => React.ReactElement;
  empty: { title: string; description: string };
  what: string;
  /** Cards side by side: how many to a row. */
  columns?: number;
  /** The service's `useQuery` (its `lib/<service>/funcs`); mikro's by default. */
  query?: typeof useMikroQuery;
  /** Sent as they are, instead of `filters`/`ordering`, for a list query of another shape. */
  variables?: Record<string, unknown>;
};

/**
 * A mikro list, thirty at a time: the offset paging of the mail list. There
 * is no total, so the list is exhausted when a page comes back short.
 */
export function PagedList<T extends { id: string }>({ document, field, filters, ordering, renderItem, empty, what, columns, query: useQuery = useMikroQuery, variables }: Props<T>) {
  const colors = useThemeColors();

  const query = useQuery<Record<string, T[]>>(document, {
    variables: variables ? { ...variables, pagination: { limit: PAGE, offset: 0 } } : { filters, ordering, pagination: { limit: PAGE, offset: 0 } },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: false,
  });
  const { loading, error } = query;
  const paged = usePagedRows<T>(query, field);
  const items = paged.rows;

  if (loading && items.length === 0) return <MikroLoadingState message={`Loading ${what}…`} />;

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) =>
        columns && columns > 1 ? (
          // An odd last card keeps its column's width.
          <View style={{ flex: 1, maxWidth: `${100 / columns}%` }}>{renderItem(item)}</View>
        ) : (
          renderItem(item)
        )
      }
      numColumns={columns}
      columnWrapperStyle={columns && columns > 1 ? { gap: 10, paddingHorizontal: 16 } : undefined}
      contentContainerStyle={columns && columns > 1 ? { gap: 10, paddingVertical: 12 } : undefined}
      refreshControl={<RefreshControl refreshing={paged.refreshing} onRefresh={() => void paged.onRefresh()} tintColor={colors.primary} />}
      onEndReached={paged.onEndReached}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        error ? <Text className="px-4 py-2 text-sm text-destructive">Could not load {what}: {error.message}</Text> : undefined
      }
      ListEmptyComponent={error ? undefined : <MikroEmptyState title={empty.title} description={empty.description} />}
      ListFooterComponent={<PagedFooter loadingMore={paged.loadingMore} moreFailed={paged.moreFailed} retry={paged.retry} />}
    />
  );
}
