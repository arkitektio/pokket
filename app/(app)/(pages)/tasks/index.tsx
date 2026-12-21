import { PagedFooter } from '@/components/ui/paged-footer';
import { PAGE, usePagedRows } from '@/lib/usePagedRows';
import { TaskRow } from '@/components/tasks/TaskRow';
import { RekuestUnavailable, TasksEmptyState, TasksLoadingState } from '@/components/tasks/states';
import { ModuleHome } from '@/components/navigation/ModuleHome';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { type ListTasksQuery, Ordering, TaskFilter, useListTasksQuery } from '@/lib/rekuest/api/graphql';
import { useTaskStream } from '@/lib/rekuest/useTaskStream';
import { usePageTitle } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { useDockFilters } from '@/lib/dock';
import * as React from 'react';
import { FlatList, RefreshControl, View } from 'react-native';

const VIEWS = [
  { key: 'all', label: 'All', filter: {}, empty: 'No tasks yet.' },
  { key: 'running', label: 'Running', filter: { isDone: false }, empty: 'Nothing is running right now.' },
  { key: 'finished', label: 'Finished', filter: { isDone: true }, empty: 'No finished tasks yet.' },
] as const satisfies readonly { key: string; label: string; filter: TaskFilter; empty: string }[];

type View_ = (typeof VIEWS)[number];

/**
 * The one task stream. Lives on the list, which stays mounted under a pushed
 * task, so both move with it.
 */
function TaskStream() {
  useTaskStream();
  return null;
}

function TaskList({ view }: { view: View_ }) {
  const colors = useThemeColors();
  // Root tasks only: children show on their parent, and the stream covers roots.
  const query = useListTasksQuery({
    variables: {
      filter: { ...view.filter, rootIsnull: true },
      ordering: [{ createdAt: Ordering.Desc }],
      pagination: { limit: PAGE, offset: 0 },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: false,
  });
  const { loading, error } = query;
  const paged = usePagedRows<ListTasksQuery['tasks'][number]>(query, 'tasks');
  const tasks = paged.rows;

  return (
    <FlatList
      data={tasks}
      keyExtractor={(t) => t.id}
      renderItem={({ item }) => <TaskRow task={item} />}
      refreshControl={<RefreshControl refreshing={paged.refreshing} onRefresh={() => void paged.onRefresh()} tintColor={colors.primary} />}
      onEndReached={paged.onEndReached}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <ModuleHome moduleKey="tasks" className="pb-2">
          <View className="gap-2">
            {error ? <Text className="px-4 text-sm text-destructive">Could not load tasks: {error.message}</Text> : null}
          </View>
        </ModuleHome>
      }
      ListEmptyComponent={
        loading ? <TasksLoadingState message="Loading tasks…" /> : <TasksEmptyState title="No tasks" description={view.empty} />
      }
      ListFooterComponent={<PagedFooter loadingMore={paged.loadingMore} moreFailed={paged.moreFailed} retry={paged.retry} />}
    />
  );
}

export default function TasksScreen() {
  // The view is in the URL, so links and the dock's filter name the same page.
  const { view: key } = useLocalSearchParams<{ view?: string }>();
  const view = VIEWS.find((v) => v.key === key) ?? VIEWS[0];
  const setView = (next: View_['key']) => router.setParams({ view: next === 'all' ? undefined : next });
  usePageTitle(view.key === 'all' ? 'Tasks' : `Tasks · ${view.label}`);
  useDockFilters([{ kind: 'one', key: 'view', label: 'Show', options: VIEWS.map(({ key, label }) => ({ key, label })), value: view.key, onChange: (key) => setView(key as View_['key']) }]);

  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<TasksLoadingState message="Connecting…" />}>
        <Guard.Rekuest fallback={<RekuestUnavailable />}>
          <TaskStream />
          <TaskList key={view.key} view={view} />
        </Guard.Rekuest>
      </Guard.Lok>
    </View>
  );
}
