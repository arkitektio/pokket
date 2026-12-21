import { PagedFooter } from '@/components/ui/paged-footer';
import { PAGE, usePagedRows } from '@/lib/usePagedRows';
import { ActionRow } from '@/components/actions/ActionRow';
import { RekuestUnavailable, TasksEmptyState, TasksLoadingState } from '@/components/tasks/states';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { type ActionsQuery, useActionsQuery } from '@/lib/rekuest/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Search, X } from 'lucide-react-native';
import * as React from 'react';
import { FlatList, Pressable, RefreshControl, TextInput, View } from 'react-native';

function ActionList({ search }: { search: string }) {
  const colors = useThemeColors();

  // With a search the server ranks; an ordering would replace that ranking.
  const query = useActionsQuery({
    variables: { filters: search ? { search } : undefined, pagination: { limit: PAGE, offset: 0 } },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: false,
  });
  const { loading, error } = query;
  const paged = usePagedRows<ActionsQuery['actions'][number]>(query, 'actions');
  const actions = paged.rows;

  if (loading && actions.length === 0) return <TasksLoadingState message="Loading actions…" />;

  return (
    <FlatList
      data={actions}
      keyExtractor={(action) => action.id}
      renderItem={({ item }) => <ActionRow action={item} />}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={paged.refreshing} onRefresh={() => void paged.onRefresh()} tintColor={colors.primary} />}
      onEndReached={paged.onEndReached}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={error ? <Text className="px-4 py-2 text-sm text-destructive">Could not load actions: {error.message}</Text> : undefined}
      ListEmptyComponent={
        error ? undefined : (
          <TasksEmptyState
            title={search ? 'Nothing matches' : 'No actions'}
            description={search ? `No action matches “${search}”.` : 'Actions show up here once an app that offers some has connected.'}
          />
        )
      }
      ListFooterComponent={<PagedFooter loadingMore={paged.loadingMore} moreFailed={paged.moreFailed} retry={paged.retry} />}
    />
  );
}

/** What the organization's apps can do: orkestrator's actions catalog, to search and run from. */
function ActionsContent() {
  const colors = useThemeColors();
  const [term, setTerm] = React.useState('');
  const [search, setSearch] = React.useState('');
  React.useEffect(() => {
    const timeout = setTimeout(() => setSearch(term.trim()), 300);
    return () => clearTimeout(timeout);
  }, [term]);

  return (
    <>
      <View className="mx-4 my-2 flex-row items-center gap-2 rounded-xl border border-border bg-card px-3">
        <Search size={18} color={colors.mutedForeground} />
        <TextInput
          value={term}
          onChangeText={setTerm}
          placeholder="Search actions"
          placeholderTextColor={colors.mutedForeground}
          autoCorrect={false}
          autoCapitalize="none"
          style={{ color: colors.foreground }}
          className="flex-1 py-3 text-base"
        />
        {term ? (
          <Pressable hitSlop={8} onPress={() => setTerm('')} accessibilityLabel="Clear">
            <X size={16} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>
      <ActionList key={search} search={search} />
    </>
  );
}

export default function ActionsScreen() {
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<TasksLoadingState message="Connecting…" />}>
        <Guard.Rekuest fallback={<RekuestUnavailable />}>
          <ActionsContent />
        </Guard.Rekuest>
      </Guard.Lok>
    </View>
  );
}
