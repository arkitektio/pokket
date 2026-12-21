import { DockSpacer } from '@/components/navigation/DockSpacer';
import { AgentCardRow, inPairs } from '@/components/agents/AgentCard';
import { RekuestUnavailable, TasksEmptyState, TasksLoadingState } from '@/components/tasks/states';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { agentSections } from '@/lib/rekuest/agents/order';
import { Ordering, useAgentsQuery } from '@/lib/rekuest/api/graphql';
import { useAgentStream } from '@/lib/rekuest/useAgentStream';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Search, X } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, RefreshControl, SectionList, TextInput, View } from 'react-native';

/**
 * How many agents are fetched. The server orders by `lastSeen` alone, so
 * active-first is sorted here, over everything fetched rather than page by page.
 */
const LIMIT = 200;

function AgentList({ search, online }: { search: string; online: boolean }) {
  const colors = useThemeColors();
  const [refreshing, setRefreshing] = React.useState(false);
  const { data, loading, error, refetch } = useAgentsQuery({
    variables: {
      filters: search || online ? { ...(search ? { search } : {}), ...(online ? { connected: true } : {}) } : undefined,
      ordering: [{ lastSeen: Ordering.Desc }],
      pagination: { limit: LIMIT, offset: 0 },
    },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: false,
  });
  // Tiles two to a row, as orkestrator's agents grid: each section's agents in pairs.
  const sections = React.useMemo(
    () =>
      agentSections(data?.agents ?? []).map((section) => ({
        ...section,
        count: section.data.length,
        data: inPairs(section.data),
      })),
    [data?.agents],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      // The error shows above the list.
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !data) return <TasksLoadingState message="Loading agents…" />;

  return (
    <SectionList
      ListFooterComponent={<DockSpacer />}
      sections={sections}
      keyExtractor={(pair) => pair.map((agent) => agent.id).join('|')}
      renderItem={({ item }) => <AgentCardRow agents={item} />}
      renderSectionHeader={({ section }) => (
        <Text className="bg-background px-4 pb-2 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {section.title} · {section.count}
        </Text>
      )}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} />}
      ListHeaderComponent={error ? <Text className="px-4 py-2 text-sm text-destructive">Could not load agents: {error.message}</Text> : undefined}
      ListEmptyComponent={
        error ? undefined : (
          <TasksEmptyState
            title={search ? 'Nothing matches' : online ? 'Nobody online' : 'No agents'}
            description={
              search
                ? `No agent matches “${search}”.`
                : online
                  ? 'No app is connected right now.'
                  : 'Agents show up here once an app that offers actions has connected.'
            }
          />
        )
      }
    />
  );
}

/** The apps registered to run actions: rekuest's agents page, online ones first, live. */
function AgentsContent() {
  const colors = useThemeColors();
  useAgentStream();
  const [online, setOnline] = React.useState(false);
  const [term, setTerm] = React.useState('');
  const [search, setSearch] = React.useState('');
  React.useEffect(() => {
    const timeout = setTimeout(() => setSearch(term.trim()), 300);
    return () => clearTimeout(timeout);
  }, [term]);

  return (
    <>
      <View className="mx-4 my-2 flex-row items-center gap-2">
        <View className="flex-1 flex-row items-center gap-2 rounded-xl border border-border bg-card px-3">
          <Search size={18} color={colors.mutedForeground} />
          <TextInput
            value={term}
            onChangeText={setTerm}
            placeholder="Search agents"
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
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: online }}
          onPress={() => setOnline((value) => !value)}
          className={`h-12 justify-center rounded-xl border px-3.5 ${online ? 'border-primary/40 bg-primary/15' : 'border-border bg-card'}`}
        >
          <Text className={`text-sm font-medium ${online ? 'text-primary' : 'text-muted-foreground'}`}>Online</Text>
        </Pressable>
      </View>
      <AgentList key={`${search}|${online}`} search={search} online={online} />
    </>
  );
}

export default function AgentsScreen() {
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<TasksLoadingState message="Connecting…" />}>
        <Guard.Rekuest fallback={<RekuestUnavailable />}>
          <AgentsContent />
        </Guard.Rekuest>
      </Guard.Lok>
    </View>
  );
}
