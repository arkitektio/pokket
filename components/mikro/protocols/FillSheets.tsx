import { PickerRow, PickerSearch, PickerSectionHeader, PickerSheet } from '@/components/bank/PickerSheet';
import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import {
  Ordering,
  ParameterType,
  type ProtocolParameterFragment,
  type ProtocolRoleFragment,
  RoleDirection,
  useGetEntityKindsQuery,
  useRoleEntityOptionsQuery,
} from '@/lib/mikro/api/graphql';
import { admittedVariables, DIRECTION_LABEL, type Pick, pickLabel, parameterProblem, roleSentence } from '@/lib/mikro/protocols';
import { dayOf } from '@/lib/mikro/entityValues';
import { SIGNED_KEYBOARD } from '@/lib/numericKeyboard';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Plus, X } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';

/** A search term that settles once typing pauses. */
function useSettled(term: string, ms = 250) {
  const [settled, setSettled] = React.useState(term);
  React.useEffect(() => {
    const timeout = setTimeout(() => setSettled(term.trim()), ms);
    return () => clearTimeout(timeout);
  }, [term, ms]);
  return settled;
}

const Done = ({ onPress, label = 'Done' }: { onPress: () => void; label?: string }) => (
  <Pressable onPress={onPress} accessibilityRole="button" className="mt-2 h-12 items-center justify-center rounded-full bg-primary active:opacity-80">
    <Text className="text-[15px] font-semibold text-primary-foreground">{label}</Text>
  </Pressable>
);

/** What fills the role so far, each with a cross to take it out. */
function Chosen({ picks, onRemove }: { picks: readonly Pick[]; onRemove: (index: number) => void }) {
  const colors = useThemeColors();
  if (!picks.length) return null;
  return (
    <View className="flex-row flex-wrap gap-1.5 px-1 pb-2">
      {picks.map((pick, index) => (
        <Pressable
          key={`${pick.type}:${pick.type === 'existing' ? pick.id : index}`}
          onPress={() => onRemove(index)}
          accessibilityLabel={`Take out ${pickLabel(pick)}`}
          className="h-9 flex-row items-center gap-1.5 rounded-full bg-primary/15 pl-3 pr-2"
        >
          <Text numberOfLines={1} className="max-w-[200px] text-[13px] font-medium text-foreground">
            {pick.type === 'new' ? `New: ${pickLabel(pick)}` : pickLabel(pick)}
          </Text>
          <X size={14} color={colors.mutedForeground} />
        </Pressable>
      ))}
    </View>
  );
}

/** A role that makes things: a new one, named, of one of the kinds the role allows. */
function NewThing({ role, onAdd }: { role: ProtocolRoleFragment; onAdd: (pick: Pick) => void }) {
  const colors = useThemeColors();
  const [name, setName] = React.useState('');
  const own = role.kinds;
  const listed = useGetEntityKindsQuery({
    variables: { filters: role.categories.length ? { category: role.categories } : {}, pagination: { limit: 40 }, ordering: [{ label: Ordering.Asc }] },
    skip: own.length > 0,
    fetchPolicy: 'cache-and-network',
  });
  const kinds = own.length ? own : (listed.data?.entityKinds ?? []);
  const [kindId, setKindId] = React.useState<string | null>(null);
  const kind = kinds.find((candidate) => candidate.id === kindId) ?? (kinds.length === 1 ? kinds[0] : null);
  return (
    <View className="gap-2 px-1 pb-2">
      <View className="flex-row items-center gap-2">
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={kind ? `Name of the new ${kind.label}` : 'Name of the new thing'}
          placeholderTextColor={colors.mutedForeground}
          style={{ color: colors.foreground }}
          className="h-11 flex-1 rounded-xl border border-border bg-background px-3 text-base"
        />
        <Pressable
          disabled={!kind}
          onPress={() => {
            if (!kind) return;
            onAdd({ type: 'new', name: name.trim(), kind: kind.id, kindLabel: kind.label });
            setName('');
          }}
          accessibilityRole="button"
          accessibilityLabel="Add"
          style={{ opacity: kind ? 1 : 0.4 }}
          className="h-11 w-11 items-center justify-center rounded-full bg-primary"
        >
          <Plus size={18} color={colors.primaryForeground} />
        </Pressable>
      </View>
      {kinds.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
          {kinds.map((candidate) => (
            <Pressable
              key={candidate.id}
              onPress={() => setKindId(candidate.id)}
              className={`h-8 justify-center rounded-full border px-3 ${kind?.id === candidate.id ? 'border-primary bg-primary/15' : 'border-border'}`}
            >
              <Text className="text-[13px] text-foreground">{candidate.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/**
 * Fill one @role of a run: search what it admits (its kinds, categories or
 * tags) and tap to add or take out, up to as many as it takes; one that takes
 * just one is filled by the tap. A role that makes things (OUT) makes a new
 * one by default, and may still name one that exists.
 */
export function RoleSheet({
  role,
  picks,
  onChange,
  visible,
  onClose,
}: {
  role: ProtocolRoleFragment | null;
  picks: readonly Pick[];
  onChange: (picks: Pick[]) => void;
  visible: boolean;
  onClose: () => void;
}) {
  const [term, setTerm] = React.useState('');
  const search = useSettled(term);
  const options = useRoleEntityOptionsQuery({
    variables: { search: search || undefined, limit: 30, ...(role ? admittedVariables(role) : {}) },
    skip: !role || !visible,
    fetchPolicy: 'cache-and-network',
  });
  if (!role) return null;
  const full = role.max != null && picks.length >= role.max;
  const chosen = new Set(picks.flatMap((pick) => (pick.type === 'existing' ? [pick.id] : [])));
  const remove = (index: number) => onChange(picks.filter((_, at) => at !== index));
  const add = (pick: Pick) => {
    if (role.max === 1) {
      onChange([pick]);
      onClose();
      return;
    }
    if (!full) onChange([...picks, pick]);
  };
  const out = role.direction === RoleDirection.Out;
  return (
    <PickerSheet visible={visible} title={`@${role.key}`} busy={options.loading} onClose={onClose}>
      <Text className="px-3 pb-2 text-sm text-muted-foreground">
        {DIRECTION_LABEL[role.direction]} · {roleSentence(role)}
      </Text>
      <Chosen picks={picks} onRemove={remove} />
      {out ? (
        <>
          <PickerSectionHeader title="Make a new one" />
          <NewThing role={role} onAdd={add} />
          <PickerSectionHeader title="Or one that exists" />
        </>
      ) : null}
      <PickerSearch value={term} onChangeText={setTerm} placeholder="Search what fits" />
      <ScrollView keyboardShouldPersistTaps="handled" className="flex-1">
        {(options.data?.entities ?? []).map((entity) => {
          const on = chosen.has(entity.id);
          return (
            <PickerRow
              key={entity.id}
              leading={<KindTile kind={entity.kind} size={26} />}
              title={entity.name}
              detail={entity.kind.label}
              selected={on}
              disabled={!on && full && role.max !== 1}
              onPress={() =>
                on ? remove(picks.findIndex((pick) => pick.type === 'existing' && pick.id === entity.id)) : add({ type: 'existing', id: entity.id, name: entity.name, kind: entity.kind.label })
              }
            />
          );
        })}
        {!options.loading && !(options.data?.entities ?? []).length ? (
          <Text className="px-3 py-4 text-sm text-muted-foreground">{search ? `Nothing that fits matches “${search}”.` : 'Nothing that fits exists yet.'}</Text>
        ) : null}
      </ScrollView>
      <Done onPress={onClose} />
    </PickerSheet>
  );
}

/** Note one #parameter of a run, as its type asks: a number (with its unit), words, yes or no, a day, one of its choices. */
export function ParameterSheet({
  parameter,
  value,
  onChange,
  visible,
  onClose,
}: {
  parameter: ProtocolParameterFragment | null;
  value: unknown;
  onChange: (value: unknown) => void;
  visible: boolean;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  if (!parameter) return null;
  const problem = parameterProblem(parameter, value);
  const numeric = parameter.type === ParameterType.Float || parameter.type === ParameterType.Int;
  let body: React.ReactNode;
  if (parameter.type === ParameterType.Bool) {
    body = (
      <View className="flex-row items-center justify-between px-3 py-2">
        <Text className="text-base text-foreground">{parameter.label ?? parameter.key}</Text>
        <Switch value={value === true} onValueChange={onChange} trackColor={{ true: colors.primary, false: colors.muted }} />
      </View>
    );
  } else if (parameter.type === ParameterType.Choice) {
    body = (
      <ScrollView className="flex-1">
        {(parameter.choices ?? []).map((choice) => (
          <PickerRow
            key={choice.value}
            title={choice.label ?? choice.value}
            detail={choice.description}
            selected={value === choice.value}
            onPress={() => {
              onChange(choice.value);
              onClose();
            }}
          />
        ))}
      </ScrollView>
    );
  } else if (numeric || parameter.type === ParameterType.String || parameter.type === ParameterType.Date) {
    body = (
      <View className="gap-1.5 px-1">
        <View className="flex-row items-center gap-2 rounded-xl border border-border bg-background px-3">
          <TextInput
            autoFocus
            value={value == null ? '' : String(value)}
            onChangeText={(text) => onChange(text)}
            keyboardType={numeric ? SIGNED_KEYBOARD : 'default'}
            placeholder={parameter.type === ParameterType.Date ? 'YYYY-MM-DD' : (parameter.label ?? parameter.key)}
            placeholderTextColor={colors.mutedForeground}
            returnKeyType="done"
            onSubmitEditing={onClose}
            style={{ color: colors.foreground }}
            className="h-12 flex-1 text-base"
          />
          {parameter.unit ? <Text className="text-base text-muted-foreground">{parameter.unit}</Text> : null}
        </View>
        {parameter.type === ParameterType.Date ? (
          <Pressable onPress={() => onChange(dayOf(new Date()))} className="self-start rounded-full border border-border px-3 py-1.5">
            <Text className="text-[13px] text-foreground">Today</Text>
          </Pressable>
        ) : null}
        {problem ? <Text className="px-1 text-xs text-destructive">{problem}</Text> : null}
        {parameter.min != null || parameter.max != null ? (
          <Text className="px-1 text-xs text-muted-foreground">
            {[parameter.min != null ? `from ${parameter.min}` : null, parameter.max != null ? `to ${parameter.max}` : null].filter(Boolean).join(' ')}
          </Text>
        ) : null}
      </View>
    );
  } else {
    body = <Text className="px-3 text-sm text-muted-foreground">This kind of value is noted on the desktop.</Text>;
  }
  return (
    <PickerSheet visible={visible} title={`#${parameter.key}`} onClose={onClose}>
      {parameter.label || parameter.description ? (
        <Text className="px-3 pb-2 text-sm text-muted-foreground">{[parameter.label, parameter.description].filter(Boolean).join(' · ')}</Text>
      ) : null}
      {body}
      <View className="flex-1" />
      <Done onPress={onClose} label={problem ? 'Fix it later' : 'Done'} />
    </PickerSheet>
  );
}
