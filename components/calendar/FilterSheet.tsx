import { PickerRow, PickerSearch, PickerSheet } from '@/components/bank/PickerSheet';
import { Text } from '@/components/ui/text';
import * as React from 'react';
import { ScrollView } from 'react-native';

export type FilterOption = { value: string; label: string; detail?: string };

function FilterBody({
  options,
  pinned,
  value,
  anyLabel,
  none = 'Nothing to pick in this stretch.',
  onChange,
}: {
  options: readonly FilterOption[];
  pinned?: FilterOption;
  value: string | null;
  anyLabel: string;
  none?: string;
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
        {options.length === 0 ? <Text className="px-3 py-2 text-sm text-muted-foreground">{none}</Text> : null}
      </ScrollView>
    </>
  );
}

/** One of a page's filters (orkestrator's FilterPicker), as a sheet of choices. */
export function FilterSheet({
  visible,
  title,
  anyLabel,
  options,
  pinned,
  none,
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
  /** Said when there is nothing to pick, or it has not come yet. */
  none?: string;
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
        none={none}
        onChange={(next) => {
          onChange(next);
          onClose();
        }}
      />
    </PickerSheet>
  );
}
