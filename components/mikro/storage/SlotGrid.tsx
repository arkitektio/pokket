import { Text } from '@/components/ui/text';
import type { DetailStorageFragment, StorageSlotFragment } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { axisLabels, fillText, sameSlot, type SlotRef } from '@/lib/mikro/storage';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Plus, Refrigerator } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

type SlotState = DetailStorageFragment['slots'][number];

/** A slot as it is sent: its indices. */
export const slotRefOf = (slot: StorageSlotFragment): SlotRef => ({ row: slot.row, column: slot.column, level: slot.level ?? undefined });

const CELL = 54;
const GAP = 4;
const EDGE = 18;

/**
 * A storage's slots as its grid (orkestrator's `SlotGrid`), row and column
 * labels at the edges, one level at a time, sideways when wider than the
 * phone. Browsing, a filled slot opens what is in it and an empty one asks
 * `onEmpty`; picking (`onPick`), only empty slots can be chosen.
 */
export function SlotGrid({
  storage,
  onEmpty,
  onPick,
  picked,
}: {
  storage: Pick<DetailStorageFragment, 'layout' | 'slots'>;
  onEmpty?: (slot: StorageSlotFragment) => void;
  onPick?: (slot: StorageSlotFragment) => void;
  picked?: SlotRef | null;
}) {
  const [level, setLevel] = React.useState(picked?.level ?? 0);
  const layout = storage.layout;
  if (!layout) return null;
  const levels = layout.levels ?? 1;
  const edges = axisLabels(layout);
  const at = new Map<string, SlotState>();
  for (const state of storage.slots) if ((state.slot.level ?? 0) === level) at.set(`${state.slot.row}:${state.slot.column}`, state);

  return (
    <View className="gap-2">
      {levels > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
          {Array.from({ length: levels }, (_, index) => (
            <Pressable
              key={index}
              onPress={() => setLevel(index)}
              accessibilityRole="tab"
              accessibilityState={{ selected: index === level }}
              className={`rounded-full border px-3 py-1 ${index === level ? 'border-primary bg-primary/15' : 'border-border bg-card'}`}
            >
              <Text className={`text-xs font-medium ${index === level ? 'text-primary' : 'text-muted-foreground'}`}>Level {index + 1}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
        <View style={{ gap: GAP }}>
          <View className="flex-row" style={{ gap: GAP, paddingLeft: EDGE + GAP }}>
            {edges.columns.map((label) => (
              <Text key={label} style={{ width: CELL }} className="text-center text-[10px] text-muted-foreground">
                {label}
              </Text>
            ))}
          </View>
          {edges.rows.map((rowLabel, row) => (
            <View key={rowLabel} className="flex-row items-center" style={{ gap: GAP }}>
              <Text style={{ width: EDGE }} className="text-center text-[10px] text-muted-foreground">
                {rowLabel}
              </Text>
              {edges.columns.map((_, column) => {
                const state = at.get(`${row}:${column}`);
                if (!state) return <View key={column} style={{ width: CELL, height: CELL }} />;
                return <Cell key={column} state={state} onEmpty={onEmpty} onPick={onPick} picked={sameSlot(picked, slotRefOf(state.slot))} />;
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const SlotLabel = ({ label }: { label: string }) => <Text className="font-mono text-[9px] text-muted-foreground">{label}</Text>;

function Cell({
  state,
  onEmpty,
  onPick,
  picked,
}: {
  state: SlotState;
  onEmpty?: (slot: StorageSlotFragment) => void;
  onPick?: (slot: StorageSlotFragment) => void;
  picked: boolean;
}) {
  const colors = useThemeColors();
  const { slot, placement, storage } = state;
  const size = { width: CELL, height: CELL };
  const base = 'justify-between overflow-hidden rounded-lg border p-1';

  if (placement) {
    return (
      <Pressable
        disabled={!!onPick}
        onPress={() => showDetail(mikroRoute.entity(placement.entity.id))}
        accessibilityLabel={`${slot.label}: ${placement.entity.name}`}
        style={[size, onPick ? { opacity: 0.45 } : null]}
        className={`${base} border-primary/30 bg-primary/10 active:bg-primary/20`}
      >
        <SlotLabel label={slot.label} />
        <Text numberOfLines={2} className="text-[10px] font-semibold leading-3 text-foreground">
          {placement.entity.name}
        </Text>
      </Pressable>
    );
  }

  if (storage) {
    return (
      <Pressable
        disabled={!!onPick}
        onPress={() => showDetail(mikroRoute.storage(storage.id))}
        accessibilityLabel={`${slot.label}: ${storage.name}`}
        style={[size, onPick ? { opacity: 0.45 } : null]}
        className={`${base} border-border bg-muted active:bg-muted/60`}
      >
        <View className="flex-row items-center justify-between">
          <SlotLabel label={slot.label} />
          <Refrigerator size={10} color={colors.mutedForeground} />
        </View>
        <Text numberOfLines={1} className="text-[10px] font-semibold text-foreground">
          {storage.name}
        </Text>
        <Text className="text-[9px] text-muted-foreground">{fillText(storage)}</Text>
      </Pressable>
    );
  }

  const handler = onPick ?? onEmpty;
  return (
    <Pressable
      disabled={!handler}
      onPress={() => handler?.(slot)}
      accessibilityLabel={onPick ? `Put it in ${slot.label}` : `${slot.label} is empty`}
      accessibilityState={{ selected: picked }}
      style={size}
      className={`${base} border-dashed ${picked ? 'border-primary bg-primary/20' : 'border-border active:bg-primary/5'}`}
    >
      <SlotLabel label={slot.label} />
      {onEmpty && !onPick ? (
        <View className="items-center">
          <Plus size={12} color={colors.mutedForeground} />
        </View>
      ) : null}
    </Pressable>
  );
}
