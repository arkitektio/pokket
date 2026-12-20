import { GraphCanvas } from '@/components/mikro/graph/GraphCanvas';
import { type Line, Lines, NodeCard, placed } from '@/components/mikro/graph/GraphPieces';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import { EntityGraphLineage, type EntityGraphFragment } from '@/lib/mikro/api/graphql';
import { boundsOf, relationsLayout } from '@/lib/mikro/graph/phoneLayout';
import { INCLUDE, relationsPicture, spineOf, type PicNode } from '@/lib/mikro/graph/pictures';
import { useEntityGraph } from '@/lib/mikro/graph/useEntityGraph';
import { Plus } from 'lucide-react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/**
 * Relations, timeless (orkestrator's `RelationsGraphFlow` on a phone): what is
 * part of what, a whole above its parts, and the curated relations between
 * them as dashed lines in a row. Four or more parts of one kind of one whole
 * are one stack until tapped. Tap a tile for what it can do.
 */
export function RelationsGraph({ answer }: { answer: EntityGraphFragment }) {
  const colors = useThemeColors();
  const { state, loading, toggle } = useEntityGraph(answer, INCLUDE.relations, EntityGraphLineage.Both);
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);

  const picture = React.useMemo(() => relationsPicture(state, opened), [state, opened]);
  const spine = React.useMemo(() => spineOf(state, picture), [state, picture]);
  const boxes = React.useMemo(() => relationsLayout(picture, state.roots), [picture, state.roots]);
  const bounds = React.useMemo(() => {
    const b = boundsOf(boxes.values());
    return { x: b.x - 24, y: b.y - 24, width: b.width + 48, height: b.height + 220 };
  }, [boxes]);

  const lines: Line[] = picture.edges.flatMap((edge) => {
    const a = boxes.get(edge.source);
    const b = boxes.get(edge.target);
    if (!a || !b) return [];
    const part = edge.style === 'part';
    const sameRow = Math.abs(a.y - b.y) < 4;
    const left = a.x < b.x;
    return [
      {
        id: edge.id,
        from: part || !sameRow ? { x: a.x + a.width / 2, y: a.y + a.height } : { x: left ? a.x + a.width : a.x, y: a.y + a.height / 2 },
        to: part || !sameRow ? { x: b.x + b.width / 2, y: b.y } : { x: left ? b.x : b.x + b.width, y: b.y + b.height / 2 },
        label: part ? undefined : edge.label,
        dashed: !part,
        strong: spine.edges.has(edge.id),
      },
    ];
  });

  const root = state.roots.find((key) => boxes.has(key)) ?? null;
  const node = selected ? state.nodes[selected] : null;

  const tile = (pic: PicNode) => {
    const box = boxes.get(pic.id);
    if (!box) return null;
    if (pic.type === 'group') {
      const first = pic.members[0];
      return (
        <Pressable
          key={pic.id}
          style={placed(box, bounds)}
          onPress={() => setOpened((had) => new Set([...had, pic.id]))}
          className="flex-row items-center gap-2 rounded-full border border-dashed border-border bg-background px-2 active:opacity-70"
        >
          <KindTile kind={first?.entityKind} size={30} round />
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="text-[13px] font-semibold text-foreground">
              {pic.members.length} × {first?.entityKind?.label ?? 'thing'}
            </Text>
            <Text className="text-[10px] text-muted-foreground">tap to show each</Text>
          </View>
        </Pressable>
      );
    }
    const thing = pic.node;
    const on = pic.root;
    const picked = selected === thing.key;
    return (
      <Pressable
        key={pic.id}
        style={[placed(box, bounds), spine.nodes.size && !spine.nodes.has(pic.id) ? { opacity: 0.6 } : null]}
        onPress={() => setSelected(picked ? null : thing.key)}
        className={`flex-row items-center gap-2 rounded-full border px-2 active:opacity-70 ${
          on || picked ? 'border-primary bg-primary/15' : 'border-border bg-card'
        }`}
      >
        <KindTile kind={thing.entityKind} size={30} round />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[13px] font-semibold text-foreground">
            {thing.name || 'Unnamed'}
          </Text>
          <Text numberOfLines={1} className="text-[10px] text-muted-foreground">
            {thing.entityKind?.label ?? 'Thing'}
            {pic.data ? ` · ${pic.data} data` : ''}
          </Text>
        </View>
        {thing.hasMore ? <Plus size={13} color={colors.primary} /> : null}
      </Pressable>
    );
  };

  return (
    <View className="flex-1">
      <GraphCanvas bounds={bounds} focus={root ? (boxes.get(root) ?? null) : null} focusKey={root ?? ''}>
        <Lines lines={lines} bounds={bounds} />
        {picture.nodes.map(tile)}
      </GraphCanvas>
      {node ? (
        <NodeCard
          node={node}
          view="relations"
          unfolded={state.unfolded.includes(node.key)}
          loading={loading === node.key}
          onToggle={() => toggle(node.key)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </View>
  );
}
