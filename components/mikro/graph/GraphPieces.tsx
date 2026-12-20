import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import { EntityGraphNodeKind } from '@/lib/mikro/api/graphql';
import { type GraphNode, moreText } from '@/lib/mikro/graph/entityGraph';
import type { Box } from '@/lib/mikro/graph/phoneLayout';
import { humanize, mikroRoute } from '@/lib/mikro/format';
import { entityGraphLink, rootKindOf } from '@/lib/mikro/graph/entityGraph';
import { router } from 'expo-router';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ClipboardList, Database, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';

/** A tile's glyph: its kind's for a thing, a clipboard for an event, a drive for data. */
export const nodeGlyph = (node: GraphNode): { kind?: GraphNode['entityKind']; icon?: LucideIcon } =>
  node.kind === EntityGraphNodeKind.Entity ? { kind: node.entityKind } : { icon: node.kind === EntityGraphNodeKind.Event ? ClipboardList : Database };

/** What a node is, in a few words: its kind, or the event's category. */
export const nodeLine = (node: GraphNode) =>
  node.kind === EntityGraphNodeKind.Entity
    ? (node.entityKind?.label ?? 'Thing')
    : node.kind === EntityGraphNodeKind.Event
      ? humanize(node.category ?? 'event')
      : humanize(node.lineageKind ?? 'data');

/** A box placed inside the canvas: its corner taken from the picture's bounds. */
export const placed = (box: Box, bounds: Box) => ({ position: 'absolute' as const, left: box.x - bounds.x, top: box.y - bounds.y, width: box.width, height: box.height });

export type Line = { id: string; from: { x: number; y: number }; to: { x: number; y: number }; label?: string; dashed?: boolean; strong?: boolean; quiet?: boolean };

/** The lines between tiles, under them: down from a bottom to a top, or across within a row. */
export function Lines({ lines, bounds }: { lines: Line[]; bounds: Box }) {
  const colors = useThemeColors();
  return (
    <Svg width={bounds.width} height={bounds.height} style={{ position: 'absolute', left: 0, top: 0 }}>
      {lines.map((line) => {
        const a = { x: line.from.x - bounds.x, y: line.from.y - bounds.y };
        const b = { x: line.to.x - bounds.x, y: line.to.y - bounds.y };
        const across = Math.abs(a.y - b.y) < 4;
        const mid = (a.y + b.y) / 2;
        const d = across ? `M${a.x} ${a.y} L${b.x} ${b.y}` : `M${a.x} ${a.y} C${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${b.y}`;
        const stroke = line.strong ? colors.primary : colors.mutedForeground;
        return (
          <React.Fragment key={line.id}>
            <Path
              d={d}
              stroke={stroke}
              strokeOpacity={line.quiet ? 0.35 : line.strong ? 0.9 : 0.6}
              strokeWidth={line.strong ? 2 : 1.5}
              strokeDasharray={line.dashed ? '5 4' : undefined}
              fill="none"
            />
            {line.label ? (
              <SvgText x={(a.x + b.x) / 2 + 4} y={across ? a.y - 6 : mid - 4} fill={colors.mutedForeground} fontSize={10} textAnchor="middle">
                {line.label}
              </SvgText>
            ) : null}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

/** What a picked tile can do: unfold or fold it, put it in the middle of a new graph, open its page. */
export function NodeCard({
  node,
  view,
  unfolded,
  loading,
  onToggle,
  onClose,
}: {
  node: GraphNode;
  view: 'lineage' | 'relations';
  unfolded: boolean;
  loading: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const glyph = nodeGlyph(node);
  const more = moreText(node);
  const entity = node.kind === EntityGraphNodeKind.Entity;
  const root = rootKindOf(node);
  return (
    <View className="absolute inset-x-3 bottom-3 gap-3 rounded-2xl border border-border bg-card p-3.5">
      <Pressable onPress={onClose} className="flex-row items-center gap-3">
        <KindTile kind={glyph.kind} icon={glyph.icon} size={38} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[15px] font-semibold text-foreground">
            {node.name || 'Unnamed'}
          </Text>
          <Text numberOfLines={2} className="text-xs text-muted-foreground">
            {[nodeLine(node), node.protocol?.name, more ? `${more} not shown` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Pressable>
      <View className="flex-row gap-2">
        {node.hasMore || unfolded ? (
          <Pressable onPress={onToggle} disabled={loading} className="h-10 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-muted active:opacity-70">
            {loading ? <ActivityIndicator size="small" /> : null}
            <Text className="text-[13px] font-semibold text-foreground">{unfolded ? 'Fold' : 'Unfold'}</Text>
          </Pressable>
        ) : null}
        {root ? (
          <Pressable
            onPress={() => router.replace(entityGraphLink(root, node.id, view) as never)}
            className="h-10 flex-1 items-center justify-center rounded-xl bg-muted active:opacity-70"
          >
            <Text className="text-[13px] font-semibold text-foreground">Center</Text>
          </Pressable>
        ) : null}
        {entity ? (
          <Pressable
            onPress={() => showDetail(mikroRoute.entity(node.id))}
            className="h-10 flex-1 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 active:opacity-70"
          >
            <Text className="text-[13px] font-semibold text-foreground">Open</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
