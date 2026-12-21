import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { Text } from '@/components/ui/text';
import { useGetStorageQuery, usePlaceEntityMutation, useStorageOptionsQuery } from '@/lib/mikro/api/graphql';
import { conditionsText, layoutText, pathText, type SlotRef } from '@/lib/mikro/storage';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronLeft, Refrigerator } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { toast } from 'sonner-native';
import { SlotGrid, slotRefOf } from './SlotGrid';

/** What a placement changes: where it is, and what the storages hold. */
export const STORAGE_REFETCH = ['GetEntity', 'GetEntityStorage', 'GetStorage', 'GetStorages'];

/**
 * Put a thing away, or move it: a storage with room for it, found by name
 * (each labelled by its whole path, so two "Box 1"s differ), then its slot
 * when it has slots.
 */
export function PutAwaySheet({
  entity,
  name,
  visible,
  onClose,
}: {
  entity: string;
  name: string;
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <PickerSheet visible={visible} title={`Put away ${name}`} onClose={onClose}>
      <Body entity={entity} onDone={onClose} />
    </PickerSheet>
  );
}

function Body({ entity, onDone }: { entity: string; onDone: () => void }) {
  const [search, setSearch] = React.useState('');
  const [storage, setStorage] = React.useState<{ id: string; label: string } | null>(null);
  if (storage) return <PickSlot entity={entity} storage={storage} onBack={() => setStorage(null)} onDone={onDone} />;
  return (
    <>
      <PickerSearch value={search} onChangeText={setSearch} placeholder="Freezer, rack, box…" />
      <StorageOptions search={search} onPick={setStorage} />
    </>
  );
}

function StorageOptions({ search, onPick }: { search: string; onPick: (storage: { id: string; label: string }) => void }) {
  const colors = useThemeColors();
  const { data, loading } = useStorageOptionsQuery({
    variables: { search: search.trim() || undefined, hasSpace: true },
    fetchPolicy: 'cache-and-network',
  });
  const options = data?.options ?? [];
  if (!options.length)
    return loading ? (
      <ActivityIndicator className="py-6" color={colors.primary} />
    ) : (
      <Text className="px-3 py-6 text-center text-sm text-muted-foreground">
        {search.trim() ? 'No storage with room has that in its name.' : 'No storage has room. Make one on the desktop.'}
      </Text>
    );
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      {options.map((option) => {
        const label = pathText(option.path);
        return (
          <PickerRow
            key={option.value}
            leading={<Refrigerator size={18} color={colors.primary} />}
            title={option.label}
            detail={option.path.length > 1 ? `in ${pathText(option.path.slice(0, -1))}` : null}
            onPress={() => onPick({ id: option.value, label })}
          />
        );
      })}
    </ScrollView>
  );
}

function PickSlot({
  entity,
  storage,
  onBack,
  onDone,
}: {
  entity: string;
  storage: { id: string; label: string };
  onBack: () => void;
  onDone: () => void;
}) {
  const colors = useThemeColors();
  const { data } = useGetStorageQuery({ variables: { id: storage.id }, fetchPolicy: 'cache-and-network' });
  const [slot, setSlot] = React.useState<SlotRef | null>(null);
  const [place, { loading }] = usePlaceEntityMutation({ refetchQueries: STORAGE_REFETCH });
  const detail = data?.storage;
  const slotted = !!detail?.layout;
  const ready = !!detail && (!slotted || !!slot);
  const putAway = async () => {
    const result = await place({ variables: { input: { entity, storage: storage.id, slot: slot ?? undefined } } }).catch(
      (error: Error) => void toast.error(`Could not put it away: ${error.message}`),
    );
    if (result?.data) onDone();
  };
  return (
    <View className="flex-1">
      <Pressable onPress={onBack} className="flex-row items-center gap-1 px-3 pb-2" hitSlop={8}>
        <ChevronLeft size={16} color={colors.primary} />
        <Text numberOfLines={1} className="flex-1 text-sm font-medium text-primary">
          {storage.label}
        </Text>
      </Pressable>
      {!detail ? (
        <ActivityIndicator className="py-6" color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }} className="-mx-3">
          <Text className="px-4 text-xs text-muted-foreground">
            {[layoutText(detail.layout), conditionsText(detail.conditions)].filter(Boolean).join(' · ') || 'No slots: it goes in loose.'}
          </Text>
          {slotted ? <SlotGrid storage={detail} onPick={(picked) => setSlot(slotRefOf(picked))} picked={slot} /> : null}
        </ScrollView>
      )}
      <Pressable
        onPress={putAway}
        disabled={!ready || loading}
        accessibilityRole="button"
        className={`h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-primary ${!ready || loading ? 'opacity-40' : 'active:opacity-80'}`}
      >
        {loading ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
        <Text className="text-[15px] font-semibold text-primary-foreground">
          {slotted && !slot ? 'Pick a slot' : 'Put it here'}
        </Text>
      </Pressable>
    </View>
  );
}
