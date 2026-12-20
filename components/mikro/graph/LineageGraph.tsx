import { GraphCanvas } from '@/components/mikro/graph/GraphCanvas';
import { type Line, Lines, NodeCard, placed } from '@/components/mikro/graph/GraphPieces';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import type { EntityGraphFragment, EntityGraphLineage } from '@/lib/mikro/api/graphql';
import { laneName, lineageLanes, portKey, type Lane, type Step } from '@/lib/mikro/graph/lineageLanes';
import { boundsOf, LANE, lineageLayout, rowY } from '@/lib/mikro/graph/phoneLayout';
import { INCLUDE } from '@/lib/mikro/graph/pictures';
import { useEntityGraph } from '@/lib/mikro/graph/useEntityGraph';
import { Plus } from 'lucide-react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** orkestrator's step colours: the same kind of event, the same colour. */
const EVENT_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#84cc16'];
/** Room at the left for the moments. */
const GUTTER = 64;

/**
 * Lineage, temporal (orkestrator's `EntityLineageFlow` on a phone): a lane
 * down from each thing, a row for each moment, steps across the lanes they
 * touch. A step's roles are its ports: tap one to unfold that way (a top port
 * back to what went in, a bottom one forth to what came out).
 */
export function LineageGraph({ answer, way }: { answer: EntityGraphFragment; way: EntityGraphLineage }) {
  const colors = useThemeColors();
  const { state, loading, toggle, togglePort, openPorts } = useEntityGraph(answer, INCLUDE.lineage, way);
  const [opened, setOpened] = React.useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);

  const lanes = React.useMemo(() => lineageLanes(state, opened, openPorts), [state, opened, openPorts]);
  const layout = React.useMemo(() => lineageLayout(lanes), [lanes]);
  const colorOf = React.useMemo(() => new Map(lanes.types.map((type, index) => [type.key, EVENT_COLORS[index % EVENT_COLORS.length]!])), [lanes.types]);
  const bounds = React.useMemo(() => {
    const b = boundsOf(layout.boxes.values());
    const bottom = Math.max(b.y + b.height, ...lanes.lanes.map((lane) => rowY(lane.ends)));
    return { x: b.x - GUTTER, y: b.y - 24, width: b.width + GUTTER + 24, height: bottom - b.y + 240 };
  }, [layout, lanes.lanes]);

  const lines: Line[] = lanes.links.flatMap((link) => {
    const from = layout.handle(link.source, link.sourceHandle, 'out');
    const to = layout.handle(link.target, link.targetHandle, 'in');
    return from && to ? [{ id: link.id, from, to, strong: lanes.spine.has(link.lane), quiet: link.kind === 'made' && !lanes.spine.has(link.lane) }] : [];
  });
  // A lane runs on past its last step to where it ends.
  for (const lane of lanes.lanes) {
    const last = [lane.id, ...lanes.steps.filter((step) => step.lanes.includes(lane.id)).map((step) => step.id)]
      .map((id) => layout.boxes.get(id))
      .filter((box) => box != null)
      .sort((a, b) => b.y - a.y)[0];
    const head = layout.boxes.get(lane.id);
    if (!last || !head) continue;
    const x = head.x + head.width / 2;
    const end = rowY(lane.ends) + LANE.row / 3;
    if (end > last.y + last.height + 4) lines.push({ id: `end:${lane.id}`, from: { x, y: last.y + last.height }, to: { x, y: end }, dashed: true, quiet: true });
  }

  const rootLane = lanes.lanes.find((lane) => lane.root) ?? lanes.lanes[0];
  const focus = rootLane ? (layout.boxes.get(rootLane.id) ?? null) : null;
  const node = selected ? state.nodes[selected] : null;

  const head = (lane: Lane) => {
    const box = layout.boxes.get(lane.id);
    if (!box) return null;
    const stack = lane.things.length > 1;
    const thing = lane.things[0];
    const picked = !stack && selected === thing?.key;
    return (
      <Pressable
        key={lane.id}
        style={placed(box, bounds)}
        onPress={() => (stack ? setOpened((had) => new Set([...had, lane.id])) : thing && setSelected(picked ? null : thing.key))}
        className={`flex-row items-center gap-1.5 rounded-full border px-1.5 active:opacity-70 ${
          lane.root || picked ? 'border-primary bg-primary/15' : stack ? 'border-dashed border-border bg-background' : 'border-border bg-card'
        }`}
      >
        <KindTile kind={thing?.entityKind} size={24} round />
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[11px] font-semibold text-foreground">
          {laneName(lane)}
        </Text>
        {!stack && thing?.hasMore ? <Plus size={11} color={colors.primary} /> : null}
      </Pressable>
    );
  };

  const step = (s: Step) => {
    const box = layout.boxes.get(s.id);
    if (!box) return null;
    const color = colorOf.get(s.type) ?? colors.primary;
    const picked = selected === s.id;
    const port = (side: 'in' | 'out') => {
      const ports = side === 'in' ? s.ins : s.outs;
      if (!ports.length) return null;
      return (
        <View style={{ position: 'absolute', left: 0, right: 0, [side === 'in' ? 'top' : 'bottom']: -15 }} className="flex-row">
          {ports.map((p) => {
            const open = openPorts.has(portKey(s.id, p));
            const more = p.hidden.length > 0;
            return (
              <Pressable key={p.id} onPress={() => togglePort(s.event, p)} hitSlop={6} className="flex-1 items-center active:opacity-60">
                <Text
                  numberOfLines={1}
                  className={`max-w-[66px] rounded-full px-1.5 text-[9px] ${open ? 'bg-primary/20 text-foreground' : 'bg-muted text-muted-foreground'}`}
                >
                  {p.role || (side === 'in' ? 'in' : 'out')}
                  {more ? ` +${p.hidden.length}` : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      );
    };
    return (
      <View key={s.id} style={placed(box, bounds)}>
        <Pressable
          onPress={() => setSelected(picked ? null : s.id)}
          style={{ borderLeftColor: color, borderLeftWidth: 4 }}
          className={`flex-1 justify-center rounded-lg border bg-card px-2 active:opacity-70 ${picked ? 'border-primary' : 'border-border'}`}
        >
          <Text numberOfLines={1} className="text-[11px] font-semibold text-foreground">
            {s.event.name || 'Event'}
          </Text>
          <Text numberOfLines={1} className="text-[9px] text-muted-foreground">
            {[s.event.protocol?.name, s.used.length ? `${s.used.length} used` : null, s.data.length ? `${s.data.length} data` : null].filter(Boolean).join(' · ') ||
              s.shape}
          </Text>
        </Pressable>
        {port('in')}
        {port('out')}
      </View>
    );
  };

  return (
    <View className="flex-1">
      <GraphCanvas bounds={bounds} focus={focus} focusKey={rootLane?.id ?? ''}>
        <Lines lines={lines} bounds={bounds} />
        {lanes.rows.map((row) => (
          <View key={row.index} style={{ position: 'absolute', left: 6, top: rowY(row.index) - bounds.y - 14, width: GUTTER - 10 }}>
            <Text numberOfLines={1} className="text-[9px] font-semibold text-muted-foreground">
              {row.label}
            </Text>
            {row.gap ? <Text className="text-[9px] text-muted-foreground/70">+{row.gap}</Text> : null}
          </View>
        ))}
        {lanes.lanes.map(head)}
        {lanes.steps.map(step)}
      </GraphCanvas>
      {node ? (
        <NodeCard
          node={node}
          view="lineage"
          unfolded={state.unfolded.includes(node.key)}
          loading={loading === node.key}
          onToggle={() => toggle(node.key)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </View>
  );
}
