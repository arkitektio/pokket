import { LineageGraph } from '@/components/mikro/graph/LineageGraph';
import { RelationsGraph } from '@/components/mikro/graph/RelationsGraph';
import { Text } from '@/components/ui/text';
import { EntityGraphLineage, EntityGraphRootKind, useGetEntityGraphQuery } from '@/lib/mikro/api/graphql';
import { rootKindFromSegment } from '@/lib/mikro/graph/entityGraph';
import { DEFAULT_DEPTH, INCLUDE, type GraphView, viewFromParam } from '@/lib/mikro/graph/pictures';
import { usePageTitle } from '@/lib/navigation';
import { selectHaptic } from '@/lib/motion';
import { router, useLocalSearchParams } from 'expo-router';
import { Minus, Plus } from 'lucide-react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

const WAYS: { way: EntityGraphLineage; label: string }[] = [
  { way: EntityGraphLineage.Both, label: 'Both' },
  { way: EntityGraphLineage.Up, label: 'Made from' },
  { way: EntityGraphLineage.Down, label: 'Made into' },
];
const VIEW_LABEL: Record<GraphView, string> = { relations: 'Relations', lineage: 'Lineage' };

/**
 * The graph around an entity, an event or a project's members, as
 * orkestrator's entity graph page has it: Relations (what is part of what,
 * timeless) or Lineage (what was made from what, over time). Every control is
 * a tap: one finger already moves the picture.
 */
export default function EntityGraphPage() {
  const colors = useThemeColors();
  const params = useLocalSearchParams<{ kind: string; id: string; view?: string; way?: string; depth?: string }>();
  const kind = rootKindFromSegment(params.kind) ?? EntityGraphRootKind.Entity;
  const view: GraphView = viewFromParam(params.view ?? null) ?? (kind === EntityGraphRootKind.Entity ? 'relations' : 'lineage');
  const way = WAYS.find((w) => w.way === params.way)?.way ?? EntityGraphLineage.Both;
  const depth = Math.min(3, Math.max(1, Number(params.depth) || DEFAULT_DEPTH[view]));
  const set = (next: Partial<{ view: GraphView; way: EntityGraphLineage; depth: number }>) => {
    selectHaptic();
    router.setParams({
      view: next.view ?? view,
      way: next.way ?? way,
      depth: String(next.depth ?? (next.view && next.view !== view ? DEFAULT_DEPTH[next.view] : depth)),
    });
  };

  const { data, loading, error } = useGetEntityGraphQuery({
    variables: { start: { kind, id: params.id }, depth, include: INCLUDE[view], lineage: view === 'lineage' ? way : EntityGraphLineage.Both },
    fetchPolicy: 'cache-and-network',
  });
  const answer = data?.entityGraph;
  const rootName = answer ? answer.nodes.find((node) => answer.roots.includes(node.key))?.name : null;
  usePageTitle(rootName ? `${VIEW_LABEL[view]} of ${rootName}` : VIEW_LABEL[view]);

  return (
    <View className="flex-1 bg-background">
      <View className="gap-2 px-4 pb-2">
        <View className="flex-row rounded-xl bg-muted p-1">
          {(['relations', 'lineage'] as const).map((v) => (
            <Pressable key={v} onPress={() => v !== view && set({ view: v })} className={`h-9 flex-1 items-center justify-center rounded-lg ${v === view ? 'bg-card' : ''}`}>
              <Text className={`text-[13px] font-semibold ${v === view ? 'text-foreground' : 'text-muted-foreground'}`}>{VIEW_LABEL[v]}</Text>
            </Pressable>
          ))}
        </View>
        <View className="flex-row items-center gap-1.5">
          {view === 'lineage'
            ? WAYS.map((w) => (
                <Pressable
                  key={w.way}
                  onPress={() => w.way !== way && set({ way: w.way })}
                  className={`h-8 justify-center rounded-full border px-3 ${w.way === way ? 'border-primary/40 bg-primary/15' : 'border-border'}`}
                >
                  <Text className={`text-xs font-medium ${w.way === way ? 'text-foreground' : 'text-muted-foreground'}`}>{w.label}</Text>
                </Pressable>
              ))
            : null}
          <View className="flex-1" />
          <Pressable disabled={depth <= 1} onPress={() => set({ depth: depth - 1 })} hitSlop={6} className="size-8 items-center justify-center rounded-full border border-border">
            <Minus size={14} color={depth <= 1 ? colors.border : colors.foreground} />
          </Pressable>
          <Text className="w-14 text-center text-xs text-muted-foreground">{depth} {depth === 1 ? 'step' : 'steps'}</Text>
          <Pressable disabled={depth >= 3} onPress={() => set({ depth: depth + 1 })} hitSlop={6} className="size-8 items-center justify-center rounded-full border border-border">
            <Plus size={14} color={depth >= 3 ? colors.border : colors.foreground} />
          </Pressable>
        </View>
      </View>
      <View className="flex-1 overflow-hidden border-t border-border">
        {answer && answer.nodes.length ? (
          view === 'lineage' ? (
            <LineageGraph key={`${kind}:${params.id}:${way}:${depth}`} answer={answer} way={way} />
          ) : (
            <RelationsGraph key={`${kind}:${params.id}:${depth}`} answer={answer} />
          )
        ) : (
          <View className="flex-1 items-center justify-center gap-2 px-8">
            {loading ? (
              <ActivityIndicator />
            ) : (
              <Text className="text-center text-sm text-muted-foreground">
                {error ? error.message : view === 'lineage' ? 'Nothing was recorded happening to it yet.' : 'It is not part of anything, nor related to anything yet.'}
              </Text>
            )}
          </View>
        )}
      </View>
    </View>
  );
}
