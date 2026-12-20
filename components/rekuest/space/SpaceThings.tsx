import { AgentMark, agentTone } from '@/components/agents/AgentCard';
import { Text } from '@/components/ui/text';
import { showDetail } from '@/lib/navigation';
import { agentRoute } from '@/lib/rekuest/agents/routes';
import type { SpacePlacementFragment } from '@/lib/rekuest/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

/** Connected things first, then by name. */
const byPresence = (a: SpacePlacementFragment, b: SpacePlacementFragment) =>
  Number(b.agent.connected) - Number(a.agent.connected) || (a.name || a.agent.name).localeCompare(b.name || b.agent.name);

/**
 * What stands in the room, as a list over it: each placement with its agent's
 * logo, greyed out while the agent is not connected; a tap opens the agent.
 * Folded to its header until opened, so the room stays in view.
 */
export function SpaceThings({ placements }: { placements: readonly SpacePlacementFragment[] }) {
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  const things = React.useMemo(() => [...placements].sort(byPresence), [placements]);
  if (!things.length) return null;
  const online = things.filter((thing) => thing.agent.connected).length;

  return (
    <View className="absolute inset-x-2 bottom-2 overflow-hidden rounded-2xl border border-border bg-background/90">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        className="flex-row items-center gap-2 px-4 py-3 active:opacity-70"
      >
        <Text className="flex-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Things · {online} of {things.length} online
        </Text>
        {open ? <ChevronDown size={16} color={colors.mutedForeground} /> : <ChevronUp size={16} color={colors.mutedForeground} />}
      </Pressable>
      {open ? (
        <ScrollView style={{ maxHeight: 260 }} className="border-t border-border">
          {things.map((thing, index) => (
            <Pressable
              key={thing.id}
              onPress={() => showDetail(agentRoute(thing.agent.id))}
              className={`flex-row items-center gap-3 px-4 py-2.5 active:bg-muted ${index > 0 ? 'border-t border-border' : ''}`}
            >
              <AgentMark agent={thing.agent} size={26} />
              <View style={agentTone(thing.agent)} className="min-w-0 flex-1">
                <Text numberOfLines={1} className="text-sm font-medium text-foreground">
                  {thing.name || thing.agent.name}
                </Text>
                <Text numberOfLines={1} className="text-xs text-muted-foreground">
                  {thing.agent.connected ? 'Online' : 'Not connected'}
                  {thing.name && thing.name !== thing.agent.name ? ` · ${thing.agent.name}` : ''}
                </Text>
              </View>
              <ChevronRight size={16} color={colors.mutedForeground} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
