import { AgentMark, agentTone } from '@/components/agents/AgentCard';
import { Text } from '@/components/ui/text';
import { switchPlace } from '@/lib/navigation';
import { agentRoute } from '@/lib/rekuest/agents/routes';
import { byActivity } from '@/lib/rekuest/agents/order';
import { Ordering, useAgentCountsQuery, useAgentsQuery } from '@/lib/rekuest/api/graphql';
import { useAgentStream } from '@/lib/rekuest/useAgentStream';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { type Href, Link } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

/** How many apps the strip shows: the most recently seen, connected ones first. */
const STRIP_LIMIT = 12;

/** "3 online · 7 total", as rekuest counts them. */
export const agentCountLabel = (online: number | undefined, total: number | undefined): string =>
  total === undefined ? '' : `${online ?? 0} online · ${total} total`;

/**
 * The organization's apps at a glance, rekuest's active agents on the phone:
 * a row of logos in the brand colour, the ones not connected greyed out, and
 * how many are online. Live over `agents:org`.
 */
export function AgentStrip() {
  const colors = useThemeColors();
  useAgentStream();
  const counts = useAgentCountsQuery({ variables: { filters: {}, online: { connected: true } }, fetchPolicy: 'cache-and-network' });
  const { data } = useAgentsQuery({
    variables: { ordering: [{ lastSeen: Ordering.Desc }], pagination: { limit: STRIP_LIMIT, offset: 0 } },
    fetchPolicy: 'cache-and-network',
  });
  const agents = React.useMemo(() => [...(data?.agents ?? [])].sort(byActivity), [data?.agents]);
  if (!agents.length) return null;
  const label = agentCountLabel(counts.data?.online.count, counts.data?.total.count);

  return (
    <View>
      <View className="mb-2 flex-row items-center justify-between px-4">
        <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Apps{label ? ` · ${label}` : ''}
        </Text>
        <Pressable onPress={() => switchPlace('/agents')} hitSlop={8} className="flex-row items-center gap-0.5 active:opacity-60">
          <Text className="text-xs font-medium text-primary">See all</Text>
          <ChevronRight size={12} color={colors.primary} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {agents.map((agent) => (
          <Link key={agent.id} href={agentRoute(agent.id) as Href} asChild>
            <Pressable
              accessibilityLabel={`${agent.app.identifier}, ${agent.connected ? 'online' : 'not connected'}`}
              className="w-16 items-center gap-1.5 active:opacity-70"
            >
              <View
                className={`h-14 w-14 items-center justify-center rounded-2xl border ${
                  agent.connected ? 'border-primary/25 bg-primary/10' : 'border-border bg-muted/40'
                }`}
              >
                <AgentMark agent={agent} size={34} />
              </View>
              <Text numberOfLines={1} style={agentTone(agent)} className="text-[11px] text-foreground">
                {agent.app.identifier}
              </Text>
            </Pressable>
          </Link>
        ))}
      </ScrollView>
    </View>
  );
}
