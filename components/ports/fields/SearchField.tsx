import { PickerRow, PickerSearch, PickerSectionHeader } from '@/components/bank/PickerSheet';
import { ColorDots, hasColors } from '@/components/structures/ColorDots';
import { Text } from '@/components/ui/text';
import { PortKind } from '@/lib/ports/kinds';
import { byGroup, declaredVariables, runSearch, type SearchOption } from '@/lib/ports/search';
import type { FormPort, StructureValue } from '@/lib/ports/types';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import type { ApolloClient } from '@apollo/client';
import * as React from 'react';
import { ActivityIndicator, FlatList } from 'react-native';

const PAGE = 25;

/** What a picked option is in the form: a structure for a structure port, the bare value otherwise. */
export const optionValue = (port: FormPort, option: SearchOption): unknown =>
  port.kind === PortKind.Structure || port.kind === PortKind.MemoryStructure
    ? ({ __identifier: port.identifier ?? '', object: option.value } satisfies StructureValue)
    : option.value;

/** The id inside a form value, whichever of the two it is. */
export const valueId = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    const object = (value as { object?: unknown }).object;
    return object === null || object === undefined ? null : String(object);
  }
  return String(value);
};

type Search = { client: ApolloClient<any>; query: string; dependencies: Record<string, unknown> };

/** The names of the chosen ids, asked for with `values`; an id nothing names shows as itself. */
export const useOptionLabels = (search: Search | null, ids: readonly string[]): Record<string, string> => {
  const [labels, setLabels] = React.useState<Record<string, string>>({});
  const idsKey = ids.join('\u0000');
  const dependenciesKey = JSON.stringify(search?.dependencies ?? {});
  const client = search?.client;
  const query = search?.query;
  React.useEffect(() => {
    const wanted = idsKey ? idsKey.split('\u0000') : [];
    if (!client || !query || wanted.length === 0) return;
    let live = true;
    runSearch(client, query, { ...JSON.parse(dependenciesKey), values: wanted, limit: wanted.length, offset: 0 }).then(
      (options) => live && setLabels((known) => ({ ...known, ...Object.fromEntries(options.map((o) => [o.value, o.label])) })),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [client, query, idsKey, dependenciesKey]);
  return labels;
};

type Row = { heading: string } | { option: SearchOption };

/** Headings only when some option names a group. */
const rowsOf = (options: readonly SearchOption[]): Row[] =>
  options.some((option) => option.group)
    ? byGroup(options).flatMap(([heading, members]) => [{ heading }, ...members.map((option) => ({ option }))])
    : options.map((option) => ({ option }));

/**
 * The sheet's body: type to search, tap to pick, more at the end of the list
 * when the query pages (declares `$limit` and `$offset`). Options are listed
 * under their group, with their colours. Mounted per showing, so it starts clean.
 */
export function SearchResults({
  search,
  isSelected,
  onPick,
  onLabel,
}: {
  search: Search;
  isSelected: (option: SearchOption) => boolean;
  onPick: (option: SearchOption) => void;
  /** Told the label of every option seen, so the field can name its value without asking again. */
  onLabel?: (option: SearchOption) => void;
}) {
  const colors = useThemeColors();
  const [term, setTerm] = React.useState('');
  const [state, setState] = React.useState<{ options: SearchOption[]; loading: boolean; error: string | null; more: boolean }>({
    options: [],
    loading: true,
    error: null,
    more: false,
  });
  const { client, query } = search;
  const dependenciesKey = JSON.stringify(search.dependencies);
  const paged = React.useMemo(() => {
    const declared = declaredVariables(query);
    return 'limit' in declared && 'offset' in declared;
  }, [query]);
  const requestRef = React.useRef(0);

  const fetchPage = React.useCallback(
    (offset: number) => {
      const request = ++requestRef.current;
      setState((previous) => ({ ...previous, loading: true }));
      runSearch(client, query, { ...JSON.parse(dependenciesKey), search: term.trim() || undefined, limit: PAGE, offset }).then(
        (page) =>
          request === requestRef.current &&
          setState((previous) => ({
            options: offset > 0 ? [...previous.options, ...page] : page,
            loading: false,
            error: null,
            more: paged && page.length === PAGE,
          })),
        (e) =>
          request === requestRef.current &&
          setState({ options: [], loading: false, error: e instanceof Error ? e.message : String(e), more: false }),
      );
    },
    [client, query, dependenciesKey, term, paged],
  );

  React.useEffect(() => {
    const timeout = setTimeout(() => fetchPage(0), term ? 250 : 0);
    return () => clearTimeout(timeout);
  }, [fetchPage, term]);

  return (
    <>
      <PickerSearch value={term} onChangeText={setTerm} placeholder="Search" />
      <FlatList
        className="flex-1"
        data={rowsOf(state.options)}
        keyExtractor={(row) => ('heading' in row ? `heading:${row.heading}` : row.option.value)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (state.more && !state.loading) fetchPage(state.options.length);
        }}
        renderItem={({ item: row }) =>
          'heading' in row ? (
            <PickerSectionHeader title={row.heading} />
          ) : (
            <PickerRow
              leading={hasColors(row.option.colors) ? <ColorDots colors={row.option.colors} /> : undefined}
              title={row.option.label}
              detail={row.option.description}
              selected={isSelected(row.option)}
              onPress={() => {
                onLabel?.(row.option);
                onPick(row.option);
              }}
            />
          )
        }
        ListFooterComponent={
          <>
            {state.loading ? <ActivityIndicator className="py-6" color={colors.primary} /> : null}
            {state.error ? <Text className="px-3 py-4 text-sm text-destructive">{state.error}</Text> : null}
            {!state.loading && !state.error && state.options.length === 0 ? (
              <Text className="px-3 py-4 text-sm text-muted-foreground">Nothing found.</Text>
            ) : null}
          </>
        }
      />
    </>
  );
}
