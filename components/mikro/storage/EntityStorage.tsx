import { CardList, Heading } from '@/components/mikro/knowledge/Pieces';
import { Text } from '@/components/ui/text';
import { type StorageConditionsFragment, type StoragePlacementFragment, useGetEntityStorageQuery, useRemoveFromStorageMutation } from '@/lib/mikro/api/graphql';
import { dayLabel, mikroRoute } from '@/lib/mikro/format';
import { conditionsText, placeText } from '@/lib/mikro/storage';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronDown, ChevronRight, PackageMinus, PackagePlus } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { STORAGE_REFETCH } from './PutAwaySheet';

/** "Freezer › Rack 3 › Box 12", each storage opening, and its slot. */
export function Place({ placement }: { placement: StoragePlacementFragment }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row flex-wrap items-center gap-1">
      {placement.storage.path.map((storage, index) => (
        <React.Fragment key={storage.id}>
          {index > 0 ? <ChevronRight size={12} color={colors.mutedForeground} /> : null}
          <Pressable hitSlop={4} onPress={() => showDetail(mikroRoute.storage(storage.id))}>
            <Text className="text-[15px] font-medium text-primary">{storage.name}</Text>
          </Pressable>
        </React.Fragment>
      ))}
      {placement.slot ? (
        <Text className="ml-1 overflow-hidden rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{placement.slot.label}</Text>
      ) : null}
    </View>
  );
}

function Action({ icon, label, busy, onPress }: { icon: typeof PackagePlus; label: string; busy?: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      className="h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-border active:bg-muted"
    >
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : React.createElement(icon, { size: 15, color: colors.primary })}
      <Text className="text-[13px] font-semibold text-foreground">{label}</Text>
    </Pressable>
  );
}

/**
 * Where a thing is kept (orkestrator's `EntityStorage`): its place now, each
 * storage opening, since when, how its kind says to keep it, and where it was
 * before. Shown when it is stored, was stored, or its kind is storable.
 */
export function EntityStorage({
  entity,
  storable,
  onPutAway,
}: {
  entity: string;
  /** Its kind's STORABLE conditions; `false` when its kind is not storable. */
  storable: StorageConditionsFragment | null | false;
  onPutAway: () => void;
}) {
  const colors = useThemeColors();
  const [history, setHistory] = React.useState(false);
  const { data } = useGetEntityStorageQuery({ variables: { id: entity }, fetchPolicy: 'cache-and-network' });
  const [remove, { loading: removing }] = useRemoveFromStorageMutation({ refetchQueries: STORAGE_REFETCH });
  const current = data?.entity?.placement;
  const earlier = (data?.entity?.placements ?? []).filter((placement) => !placement.current);
  if (!data || (!current && !earlier.length && storable === false)) return null;
  const how = storable ? conditionsText(storable) : undefined;

  return (
    <>
      <Heading title="Stored" />
      <View className="mx-4 gap-3 rounded-2xl border border-border bg-card p-4">
        {current ? (
          <View className="gap-1">
            <Place placement={current} />
            <Text className="text-xs text-muted-foreground">
              Since {dayLabel(current.placedAt)}
              {current.note ? ` · ${current.note}` : ''}
            </Text>
          </View>
        ) : (
          <Text className="text-sm text-muted-foreground">Not put away anywhere.</Text>
        )}
        {how ? <Text className="text-xs text-muted-foreground">Keep at {how}</Text> : null}
        <View className="flex-row gap-2">
          <Action icon={PackagePlus} label={current ? 'Move' : 'Put away'} onPress={onPutAway} />
          {current ? (
            <Action icon={PackageMinus} label="Take out" busy={removing} onPress={() => remove({ variables: { input: { entity } } })} />
          ) : null}
        </View>
        {earlier.length ? (
          <View className="gap-1.5">
            <Pressable onPress={() => setHistory(!history)} className="flex-row items-center gap-1" hitSlop={6}>
              <Text className="text-xs text-muted-foreground">Where it was before · {earlier.length}</Text>
              {history ? <ChevronDown size={12} color={colors.mutedForeground} /> : <ChevronRight size={12} color={colors.mutedForeground} />}
            </Pressable>
            {history
              ? earlier.map((placement) => (
                  <View key={placement.id} className="gap-0.5">
                    <Text className="text-[13px] text-foreground">{placeText(placement)}</Text>
                    <Text className="text-[11px] text-muted-foreground">
                      {dayLabel(placement.placedAt)} to {placement.removedAt ? dayLabel(placement.removedAt) : 'now'}
                    </Text>
                  </View>
                ))
              : null}
          </View>
        ) : null}
      </View>
    </>
  );
}

/** Stored places as rows: what a storage's loose contents list. */
export function PlacementRows({ placements }: { placements: readonly StoragePlacementFragment[] }) {
  return <CardList>{placements.map((placement) => <PlacementRow key={placement.id} placement={placement} />)}</CardList>;
}

function PlacementRow({ placement }: { placement: StoragePlacementFragment }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={() => showDetail(mikroRoute.entity(placement.entity.id))} className="flex-row items-center gap-3 px-4 py-3 active:bg-muted">
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14px] text-foreground">
          {placement.entity.name}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {[placement.entity.kind.label, `since ${dayLabel(placement.placedAt)}`, placement.note].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}
