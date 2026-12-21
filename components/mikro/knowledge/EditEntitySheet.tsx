import { PickerSheet } from '@/components/bank/PickerSheet';
import { specLabel, useEntityUpdate } from '@/components/mikro/knowledge/EntityEditing';
import { DatePicker } from '@/components/ports/fields/DateField';
import { PickerButton } from '@/components/ports/fields/ChoiceField';
import { Text } from '@/components/ui/text';
import { type BehaviourType, type EntityParameterFragment, ParameterType } from '@/lib/mikro/api/graphql';
import { changedKeys, dateOf, dayOf, nameEditable, parseRaw, type Raw, rawOf, sheetEditable } from '@/lib/mikro/entityValues';
import { numericKeyboard } from '@/lib/numericKeyboard';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

export type EditedEntity = {
  id: string;
  name: string;
  attributes: unknown;
  withheldAttributes: readonly string[];
  kind: { label: string; attributes: readonly EntityParameterFragment[]; behaviours: readonly { type: BehaviourType; pseudonymTemplate?: string | null }[] };
};

/** Refetched after a save: its expiry and stock may be read from its columns. */
const REFETCH = ['GetEntity', 'GetKindEntities'];

const FIELD = 'rounded-xl border border-border bg-background px-3 py-3 text-base';

/** What a field asks for, under it: its description, the range of a number, how peaks and stains are typed. */
const hintOf = (spec: EntityParameterFragment): string | undefined => {
  if (spec.type === ParameterType.Peaks) return 'Excitation, emission in nm; or emission alone';
  if (spec.type === ParameterType.Stain) return 'Absorbance (nm); stain vector (red, green, blue); either or both';
  const range =
    spec.min != null && spec.max != null ? `From ${spec.min} to ${spec.max}.` : spec.min != null ? `At least ${spec.min}.` : spec.max != null ? `At most ${spec.max}.` : '';
  return [spec.description?.trim(), range].filter(Boolean).join(' ') || undefined;
};

const PLACEHOLDER: Partial<Record<ParameterType, string>> = {
  [ParameterType.Peaks]: '495, 519',
  [ParameterType.Stain]: '540; 0.65, 0.70, 0.29',
  [ParameterType.Int]: '0',
  [ParameterType.Float]: '0.0',
};

/** Few options side by side; the one picked is filled, a tap on it again clears it. */
function Options({ options, value, onChange }: { options: { value: string | boolean; label: string }[]; value: Raw; onChange: (value: Raw) => void }) {
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {options.map((option) => {
        const on = value === option.value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(on ? undefined : option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            className={`h-9 justify-center rounded-full border px-3.5 ${on ? 'border-primary bg-primary' : 'border-border bg-background active:bg-muted'}`}
          >
            <Text className={`text-[14px] ${on ? 'font-semibold text-primary-foreground' : 'text-foreground'}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A day: the month opens under the field, picking one closes it. */
function DayInput({ value, onChange }: { value: Raw; onChange: (value: Raw) => void }) {
  const [open, setOpen] = React.useState(false);
  const day = dateOf(value);
  return (
    <>
      <PickerButton
        text={day ? day.toLocaleDateString(undefined, { dateStyle: 'medium' }) : null}
        placeholder="No date"
        onPress={() => setOpen((was) => !was)}
      />
      {open ? (
        <View className="-mx-3 pt-2">
          <DatePicker
            initial={day}
            clearable={!!day}
            time={false}
            onDone={(date) => {
              onChange(date ? dayOf(date) : undefined);
              setOpen(false);
            }}
          />
        </View>
      ) : null}
    </>
  );
}

function AttributeInput({ spec, value, onChange }: { spec: EntityParameterFragment; value: Raw; onChange: (value: Raw) => void }) {
  const colors = useThemeColors();
  switch (spec.type) {
    case ParameterType.Bool:
      return (
        <Options
          options={[
            { value: true, label: 'Yes' },
            { value: false, label: 'No' },
          ]}
          value={value}
          onChange={onChange}
        />
      );
    case ParameterType.Choice:
      return <Options options={(spec.choices ?? []).map((choice) => ({ value: choice.value, label: choice.label?.trim() || choice.value }))} value={value} onChange={onChange} />;
    case ParameterType.Date:
      return <DayInput value={value} onChange={onChange} />;
    default: {
      const numeric = spec.type === ParameterType.Int || spec.type === ParameterType.Float;
      return (
        <TextInput
          value={typeof value === 'string' ? value : ''}
          onChangeText={onChange}
          placeholder={PLACEHOLDER[spec.type] ?? '—'}
          placeholderTextColor={colors.mutedForeground}
          keyboardType={
            numeric
              ? numericKeyboard({ whole: spec.type === ParameterType.Int, min: spec.min })
              : spec.type === ParameterType.Peaks && Platform.OS === 'ios'
                ? 'numbers-and-punctuation'
                : 'default'
          }
          autoCorrect={!numeric}
          style={{ color: colors.foreground }}
          className={`${FIELD} ${numeric ? 'tabular-nums' : ''}`}
        />
      );
    }
  }
}

/**
 * Its name and what its kind records, as a sheet (orkestrator's
 * `EditEntityAttributesForm`): a blanked value is removed, only what changed
 * is sent. Values kept from you are not offered; nor are kinds (pokket has
 * no kind picker), nor the name of a person, which is a pseudonym.
 */
export function EditEntitySheet({ entity, visible, onClose }: { entity: EditedEntity; visible: boolean; onClose: () => void }) {
  return (
    <PickerSheet visible={visible} title={`Edit ${entity.name}`} onClose={onClose}>
      <Form entity={entity} onDone={onClose} />
    </PickerSheet>
  );
}

function Form({ entity, onDone }: { entity: EditedEntity; onDone: () => void }) {
  const colors = useThemeColors();
  const specs = entity.kind.attributes.filter((spec) => sheetEditable(spec) && !entity.withheldAttributes.includes(spec.key));
  const renamable = nameEditable(entity.kind.behaviours);
  const [name, setName] = React.useState(entity.name);
  const [initial] = React.useState<Record<string, Raw>>(() => {
    const values = (entity.attributes ?? {}) as Record<string, unknown>;
    return Object.fromEntries(specs.map((spec) => [spec.key, rawOf(spec, values[spec.key])]));
  });
  const [raws, setRaws] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const { save, saving } = useEntityUpdate({ refetch: REFETCH });
  const ready = (!renamable || name.trim().length > 0) && !saving;

  const submit = async () => {
    const values: Record<string, unknown> = {};
    const wrong: Record<string, string> = {};
    const changed = changedKeys(initial, raws);
    for (const spec of specs) {
      if (!changed.includes(spec.key)) continue;
      try {
        values[spec.key] = parseRaw(spec, raws[spec.key]);
      } catch (e) {
        wrong[spec.key] = e instanceof Error ? e.message : String(e);
      }
    }
    setErrors(wrong);
    if (Object.keys(wrong).length) return;
    if (await save(entity, values, renamable ? name : undefined)) onDone();
  };

  return (
    <View className="flex-1">
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" className="flex-1" contentContainerClassName="gap-4 px-3 pb-4">
        <View className="gap-1">
          <Text className="text-xs text-muted-foreground">Name</Text>
          {renamable ? (
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={`Which ${entity.kind.label.toLowerCase()}`}
              placeholderTextColor={colors.mutedForeground}
              style={{ color: colors.foreground }}
              className={FIELD}
            />
          ) : (
            <Text className="text-sm text-muted-foreground">{entity.name}: named by its pseudonym, which stays.</Text>
          )}
        </View>
        {specs.map((spec) => {
          const hint = hintOf(spec);
          return (
            <View key={spec.key} className="gap-1">
              <Text className="text-xs text-muted-foreground">{specLabel(spec)}</Text>
              <AttributeInput spec={spec} value={raws[spec.key]} onChange={(value) => setRaws((was) => ({ ...was, [spec.key]: value }))} />
              {errors[spec.key] ? (
                <Text className="text-xs text-destructive">{errors[spec.key]}</Text>
              ) : hint ? (
                <Text className="text-xs text-muted-foreground">{hint}</Text>
              ) : null}
            </View>
          );
        })}
        {entity.withheldAttributes.length ? (
          <Text className="text-xs text-muted-foreground">
            {entity.withheldAttributes.length === 1 ? 'One value is' : `${entity.withheldAttributes.length} values are`} kept from you while you are blind.
          </Text>
        ) : null}
      </ScrollView>
      <Pressable
        onPress={() => void submit()}
        disabled={!ready}
        accessibilityRole="button"
        className={`mx-3 mt-2 h-12 flex-row items-center justify-center gap-2 rounded-2xl bg-primary ${ready ? 'active:opacity-80' : 'opacity-40'}`}
      >
        {saving ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
        <Text className="text-[15px] font-semibold text-primary-foreground">Save</Text>
      </Pressable>
    </View>
  );
}
