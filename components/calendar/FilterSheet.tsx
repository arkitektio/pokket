import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronDown, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView } from 'react-native';

export type FilterOption = { value: string; label: string; detail?: string };

/** A filter's chip on the page: its name and what it is set to; a tap opens its sheet. */
export function FilterChip({ icon: Icon, label, value, onPress }: { icon: LucideIcon; label: string; value: string | null; onPress: () => void }) {
  const colors = useThemeColors();
  const set = value != null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? 'any'}`}
      className={cn('flex-row items-center gap-1.5 rounded-full border px-3 py-1.5', set ? 'border-primary bg-primary/10' : 'border-border bg-card')}
    >
      <Icon size={14} color={set ? colors.primary : colors.mutedForeground} />
      <Text numberOfLines={1} className={cn('max-w-40 text-sm', set ? 'font-medium text-primary' : 'text-foreground')}>
        {value ?? label}
      </Text>
      <ChevronDown size={14} color={set ? colors.primary : colors.mutedForeground} />
    </Pressable>
  );
}

function FilterBody({
  options,
  pinned,
  value,
  anyLabel,
  onChange,
}: {
  options: readonly FilterOption[];
  pinned?: FilterOption;
  value: string | null;
  anyLabel: string;
  onChange: (value: string | null) => void;
}) {
  const [search, setSearch] = React.useState('');
  const needle = search.trim().toLowerCase();
  const shown = needle ? options.filter((option) => `${option.label} ${option.detail ?? ''}`.toLowerCase().includes(needle)) : options;
  return (
    <>
      {options.length > 8 ? <PickerSearch value={search} onChangeText={setSearch} placeholder="Find…" /> : null}
      <ScrollView keyboardShouldPersistTaps="handled">
        <PickerRow title={anyLabel} selected={value == null} onPress={() => onChange(null)} />
        {pinned ? <PickerRow title={pinned.label} detail={pinned.detail} selected={value === pinned.value} onPress={() => onChange(pinned.value)} /> : null}
        {shown.map((option) => (
          <PickerRow key={option.value} title={option.label} detail={option.detail} selected={value === option.value} onPress={() => onChange(option.value)} />
        ))}
        {options.length === 0 ? <Text className="px-3 py-2 text-sm text-muted-foreground">Nothing to pick in this stretch.</Text> : null}
      </ScrollView>
    </>
  );
}

/** One of the calendar's filters (orkestrator's FilterPicker), as a sheet of choices. */
export function FilterSheet({
  visible,
  title,
  anyLabel,
  options,
  pinned,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  anyLabel: string;
  options: readonly FilterOption[];
  /** A choice above the rest ("All people"). */
  pinned?: FilterOption;
  value: string | null;
  onChange: (value: string | null) => void;
  onClose: () => void;
}) {
  return (
    <PickerSheet visible={visible} title={title} onClose={onClose}>
      <FilterBody
        options={options}
        pinned={pinned}
        value={value}
        anyLabel={anyLabel}
        onChange={(next) => {
          onChange(next);
          onClose();
        }}
      />
    </PickerSheet>
  );
}
