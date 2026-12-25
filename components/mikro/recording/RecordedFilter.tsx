import { PickerRow, PickerSheet } from '@/components/bank/PickerSheet';
import { Text } from '@/components/ui/text';
import type { DockFilter } from '@/lib/dock';
import type { ReadFilterInput } from '@/lib/mikro/api/graphql';
import { isSound, READ, readFilter, recordedLabel, SOUGHT, STATED, soughtKind, type RecordedSought, type SoughtField, type SoughtRow } from '@/lib/mikro/recording/recordedSought';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronLeft, Plus, X } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

const Chip = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected: on }}
    className={`rounded-full border px-3 py-1.5 active:opacity-60 ${on ? 'border-primary bg-primary/15' : 'border-border'}`}
  >
    <Text className={`text-xs ${on ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{label}</Text>
  </Pressable>
);

/** What is asked of one part: a number with its unit, or one of a few names. */
function Field({ field, typed = '', onChange }: { field: SoughtField; typed?: string; onChange: (next: string) => void }) {
  const colors = useThemeColors();
  const sound = isSound(typed, field);
  if (field.options)
    return (
      <View className="gap-1.5">
        <Text className="text-xs text-muted-foreground">{field.word}</Text>
        <View className="flex-row flex-wrap gap-1.5">
          {field.options.map(([value, label]) => (
            <Chip key={value} label={label} on={typed === value} onPress={() => onChange(typed === value ? '' : value)} />
          ))}
        </View>
      </View>
    );
  return (
    <View className="flex-row items-center gap-3">
      <Text className="w-28 text-xs text-muted-foreground">{field.word}</Text>
      <TextInput
        value={typed}
        onChangeText={onChange}
        placeholder={field.eg}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel={field.word}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ color: colors.foreground }}
        className={`flex-1 rounded-lg border bg-background px-3 py-2 text-sm ${sound ? 'border-border' : 'border-destructive'}`}
      />
      <Text className="w-12 text-xs text-muted-foreground">{field.units?.[0].replace('um', 'µm').replace('**2', '²') ?? ''}</Text>
    </View>
  );
}

function Row({ row, onChange, onDrop }: { row: SoughtRow; onChange: (next: SoughtRow) => void; onDrop: () => void }) {
  const colors = useThemeColors();
  const kind = soughtKind(row.kind);
  if (!kind) return null;
  return (
    <View className="gap-2.5 rounded-xl border border-border p-3">
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-sm font-medium text-foreground">{kind.label}</Text>
        {row.kind === READ || row.kind === STATED ? null : (
          <>
            <Chip label="Used" on={!row.not} onPress={() => onChange({ kind: row.kind, said: row.said })} />
            <Chip label="Not used" on={!!row.not} onPress={() => onChange({ kind: row.kind, not: true, said: row.said })} />
          </>
        )}
        <Pressable hitSlop={10} onPress={onDrop} accessibilityRole="button" accessibilityLabel={`Drop ${kind.label}`} className="pl-1 active:opacity-60">
          <X size={16} color={colors.mutedForeground} />
        </Pressable>
      </View>
      {kind.fields.map((field) => (
        <Field key={field.key} field={field} typed={row.said[field.key]} onChange={(next) => onChange({ ...row, said: { ...row.said, [field.key]: next } })} />
      ))}
    </View>
  );
}

/** The rows of the filter, and the parts one more may be about. */
export function RecordedRows({ value, onChange }: { value: RecordedSought; onChange: (next: RecordedSought) => void }) {
  const colors = useThemeColors();
  const [adding, setAdding] = React.useState(value.length === 0);
  // The readout and what the machine states are asked once.
  const once = new Set(value.filter(({ kind }) => kind === READ || kind === STATED).map(({ kind }) => kind));
  if (adding)
    return (
      <ScrollView className="flex-1">
        {value.length > 0 ? <PickerRow leading={<ChevronLeft size={16} color={colors.mutedForeground} />} title="Back" onPress={() => setAdding(false)} /> : null}
        {SOUGHT.filter(({ kind }) => !once.has(kind)).map(({ kind, label, fields }) => (
          <PickerRow
            key={kind}
            title={label}
            detail={fields.map(({ word }) => word).join(', ')}
            onPress={() => {
              onChange([...value, { kind, said: {} }]);
              setAdding(false);
            }}
          />
        ))}
      </ScrollView>
    );
  return (
    <ScrollView className="flex-1" contentContainerClassName="gap-2 px-1 pb-4" keyboardShouldPersistTaps="handled">
      <Text className="px-2 text-xs text-muted-foreground">
        All of this was so during the same readout. A number means about that much; {'> 5, < 5'} and 5-10 work too.
      </Text>
      {value.map((row, at) => (
        // A row has no name of its own: two lasers are told apart by where they stand.
        <Row
          key={at}
          row={row}
          onChange={(next) => onChange(value.map((one, index) => (index === at ? next : one)))}
          onDrop={() => {
            onChange(value.filter((_, index) => index !== at));
            if (value.length === 1) setAdding(true);
          }}
        />
      ))}
      <View className="flex-row gap-2 px-1 pt-1">
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button" className="flex-row items-center gap-1.5 rounded-full border border-border px-3.5 py-2 active:opacity-60">
          <Plus size={14} color={colors.foreground} />
          <Text className="text-sm text-foreground">Add a part</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onChange([]);
            setAdding(true);
          }}
          accessibilityRole="button"
          className="rounded-full px-3.5 py-2 active:opacity-60"
        >
          <Text className="text-sm text-muted-foreground">Anything</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

/**
 * How the data was recorded, for a list's tray (orkestrator's "Recorded with"
 * pill): which laser, objective or magnet, and how it was set. The list asks
 * again when the sheet closes, not on every letter.
 */
export const useRecordedFilter = (): { read: ReadFilterInput | undefined; label: string | null; clear: () => void; filter: DockFilter; sheet: React.ReactElement } => {
  const [value, setValue] = React.useState<RecordedSought>([]);
  const [draft, setDraft] = React.useState<RecordedSought | null>(null);
  const read = React.useMemo(() => readFilter(value), [value]);
  const label = read ? recordedLabel(value) : null;
  return {
    read,
    label,
    clear: () => setValue([]),
    filter: { kind: 'sheet', key: 'recorded', label: 'Recorded with', value: label, onOpen: () => setDraft(value) },
    sheet: (
      <PickerSheet
        visible={draft !== null}
        title="Recorded with"
        onClose={() => {
          setValue(draft ?? []);
          setDraft(null);
        }}
      >
        <RecordedRows value={draft ?? []} onChange={setDraft} />
      </PickerSheet>
    ),
  };
};
