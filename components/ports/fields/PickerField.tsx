import { StructurePickerControl, type PickerRequest } from '@/components/structures/StructurePickerControl';
import { Text } from '@/components/ui/text';
import { structureKindName } from '@/lib/lovekit/call/structures';
import { PortKind } from '@/lib/ports/kinds';
import { portLabel, portPlaceholder } from '@/lib/ports/presentation';
import { declaredVariables, runSearch } from '@/lib/ports/search';
import { useWardClient } from '@/lib/ports/wards';
import { useStructureOptions } from '@/lib/structures/hooks';
import { constraintInput, findOptionSource, type DescriptorConstraint, type StructureOption } from '@/lib/structures/options';
import { SIGNED_KEYBOARD } from '@/lib/numericKeyboard';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { usePortField, useWidgetDependencies } from '../context';
import { StructureField, type FieldProps } from './Scalars';
import { optionValue, valueId } from './SearchField';

/** The constraints a port carries, as the picker shows them. */
const requiresOf = (port: FieldProps['port']): DescriptorConstraint[] =>
  ((port as { requires?: readonly DescriptorConstraint[] | null }).requires ?? []).filter(Boolean).map(constraintInput);

/** What one of these is called: "lens" for `@mikro/lens`, the label for anything else. */
const nounOf = (port: FieldProps['port']): string =>
  port.kind === PortKind.Structure && port.identifier ? structureKindName(port.identifier).toLowerCase() : portLabel(port).toLowerCase();

type FilterPort = { key: string; kind: string; label?: string | null; description?: string | null };

/** A filter's text as the variable it is: a number for a number, as typed otherwise. */
const filterValue = (filter: FilterPort, text: string): unknown => {
  if (text.trim() === '') return undefined;
  if (filter.kind === PortKind.Int || filter.kind === PortKind.Float) {
    const number = Number(text.replace(',', '.'));
    return Number.isFinite(number) ? (filter.kind === PortKind.Int ? Math.trunc(number) : number) : undefined;
  }
  return text;
};

/**
 * A search widget's own filters (`SearchAssignWidget.filters`): each a small
 * port whose value is handed to the query as the variable of its key. A
 * switch is a chip that turns on; anything else is typed in.
 */
function Filters({
  filters,
  values,
  onChange,
}: {
  filters: readonly FilterPort[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
}) {
  const colors = useThemeColors();
  const [texts, setTexts] = React.useState<Record<string, string>>({});
  return (
    <View className="mb-2 flex-row flex-wrap gap-1.5 px-1">
      {filters.map((filter) => {
        const label = filter.label || filter.key;
        if (filter.kind === PortKind.Bool) {
          const on = values[filter.key] === true;
          return (
            <Pressable
              key={filter.key}
              accessibilityRole="switch"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(filter.key, on ? undefined : true)}
              className={cn('rounded-full border px-3 py-1', on ? 'border-primary bg-primary' : 'border-border')}
            >
              <Text className={cn('text-xs', on ? 'text-primary-foreground' : 'text-foreground')}>{label}</Text>
            </Pressable>
          );
        }
        return (
          <TextInput
            key={filter.key}
            value={texts[filter.key] ?? ''}
            onChangeText={(text) => {
              setTexts((known) => ({ ...known, [filter.key]: text }));
              onChange(filter.key, filterValue(filter, text));
            }}
            placeholder={label}
            placeholderTextColor={colors.mutedForeground}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType={filter.kind === PortKind.Int || filter.kind === PortKind.Float ? SIGNED_KEYBOARD : 'default'}
            style={{ color: colors.foreground }}
            className="min-w-[96px] rounded-full border border-border px-3 py-1 text-xs"
          />
        );
      })}
    </View>
  );
}

/**
 * One value picked from a list, after orkestrator's `StructurePickerWidget`:
 * the port's own search (a SEARCH widget's query, run on its ward) or, for a
 * structure port with none, the source pokket has for its identifier. The
 * chosen value is shown by its name, and what the input requires as chips.
 * With neither, a structure falls back to its id typed in.
 */
export function PickerField(props: FieldProps) {
  const { port, path, widget } = props;
  const search = widget?.__typename === 'SearchAssignWidget' ? widget : null;
  const client = useWardClient(search?.ward);
  const query: string = search?.query ?? '';
  const source = useStructureOptions(!search && port.kind === PortKind.Structure ? (port.identifier ?? '') : '');
  const { value, onChange } = usePortField(path);
  const { values: dependencies, met, waitingFor } = useWidgetDependencies(search?.dependencies, path);
  const filters: readonly FilterPort[] = React.useMemo(() => (search?.filters ?? []).filter(Boolean), [search?.filters]);
  const [filterValues, setFilterValues] = React.useState<Record<string, unknown>>({});

  const requires = React.useMemo(() => requiresOf(port), [port]);
  const requiresKey = JSON.stringify(requires);
  // The filters narrow a listing; the dependencies are what the query needs.
  const dependenciesKey = JSON.stringify(dependencies);
  const filtersKey = JSON.stringify(filterValues);
  const declared = React.useMemo(() => (query ? declaredVariables(query) : {}), [query]);
  const queried = Boolean(client && query);

  const load = React.useCallback(
    async (request: PickerRequest): Promise<StructureOption[]> => {
      // A held value is resolved by its id alone, so it shows even when it no
      // longer meets what narrows the list.
      const listing = !request.ids;
      if (queried && client) {
        const options = await runSearch(client, query, {
          ...(listing ? JSON.parse(filtersKey) : {}),
          ...JSON.parse(dependenciesKey),
          search: listing ? request.search : undefined,
          values: request.ids,
          limit: request.limit,
          offset: request.offset,
          requires: listing && requires.length ? requires : undefined,
        });
        return options.map((option) => ({ ...option, description: option.description ?? undefined }));
      }
      if (!source) return [];
      return source(
        request.ids
          ? { values: request.ids }
          : { search: request.search, requires: JSON.parse(requiresKey), limit: request.limit, offset: request.offset },
      );
    },
    // `requires` is read through its key: the port is a rebuilt object on most renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queried, client, query, dependenciesKey, filtersKey, source, requiresKey],
  );

  if (!queried && !source) {
    if (port.kind === PortKind.Structure) return <StructureField {...props} />;
    return <Text className="text-sm text-muted-foreground">This app cannot search {search?.ward || 'this service'}.</Text>;
  }

  const sourceInfo = port.identifier ? findOptionSource(port.identifier) : undefined;
  const shownRequires = queried ? ('requires' in declared ? requires : []) : sourceInfo?.honoursRequires ? requires : [];
  const id = valueId(value);

  return (
    <StructurePickerControl
      value={id ?? undefined}
      onChange={(next) => onChange(next === undefined ? null : optionValue(port, { value: next, label: next }))}
      noun={nounOf(port)}
      load={load}
      requires={shownRequires}
      paged={queried ? 'limit' in declared && 'offset' in declared : Boolean(sourceInfo?.paged)}
      placeholder={met ? portPlaceholder(port, widget) || undefined : `Waiting for ${waitingFor.join(', ')}`}
      disabled={!met}
      header={
        filters.length > 0 ? (
          <Filters
            filters={filters}
            values={filterValues}
            onChange={(key, next) => setFilterValues((known) => ({ ...known, [key]: next }))}
          />
        ) : undefined
      }
    />
  );
}
