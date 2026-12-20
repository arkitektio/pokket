import { StructurePickerControl, type PickerRequest } from '@/components/structures/StructurePickerControl';
import { Text } from '@/components/ui/text';
import { structureKindName } from '@/lib/lovekit/call/structures';
import { PortKind } from '@/lib/ports/kinds';
import { portLabel, portPlaceholder } from '@/lib/ports/presentation';
import { declaredVariables, runSearch } from '@/lib/ports/search';
import { useWardClient } from '@/lib/ports/wards';
import { useStructureOptions } from '@/lib/structures/hooks';
import { findOptionSource, type DescriptorConstraint, type StructureOption } from '@/lib/structures/options';
import * as React from 'react';
import { usePortField, useWidgetDependencies } from '../context';
import { StructureField, type FieldProps } from './Scalars';
import { optionValue, valueId } from './SearchField';

/** The constraints a port carries, as the picker shows them. */
const requiresOf = (port: FieldProps['port']): DescriptorConstraint[] =>
  ((port as { requires?: readonly DescriptorConstraint[] | null }).requires ?? []).filter(Boolean);

/** What one of these is called: "lens" for `@mikro/lens`, the label for anything else. */
const nounOf = (port: FieldProps['port']): string =>
  port.kind === PortKind.Structure && port.identifier ? structureKindName(port.identifier).toLowerCase() : portLabel(port).toLowerCase();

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

  const requires = React.useMemo(() => requiresOf(port), [port]);
  const requiresKey = JSON.stringify(requires);
  const dependenciesKey = JSON.stringify(dependencies);
  const declared = React.useMemo(() => (query ? declaredVariables(query) : {}), [query]);
  const queried = Boolean(client && query);

  const load = React.useCallback(
    async (request: PickerRequest): Promise<StructureOption[]> => {
      // A held value is resolved by its id alone, so it shows even when it no
      // longer meets what narrows the list.
      const listing = !request.ids;
      if (queried && client) {
        const options = await runSearch(client, query, {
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
    [queried, client, query, dependenciesKey, source, requiresKey],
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
    />
  );
}
