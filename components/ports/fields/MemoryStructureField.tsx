import { StructurePickerControl, type PickerRequest } from '@/components/structures/StructurePickerControl';
import { structureKindName } from '@/lib/lovekit/call/structures';
import type { StructureValue } from '@/lib/ports/types';
import {
  SearchMemoryDrawerDocument,
  type SearchMemoryDrawerQuery,
  type SearchMemoryDrawerQueryVariables,
} from '@/lib/rekuest/api/graphql';
import { useServiceClient } from '@/lib/structures/hooks';
import type { StructureOption } from '@/lib/structures/options';
import * as React from 'react';
import { usePortBinding, usePortField } from '../context';
import { Notice } from './Notice';
import type { FieldProps } from './Scalars';

/**
 * Something the agent holds in memory (a drawer), after orkestrator's
 * `MemoryStructureWidget`: listed from the implementation the form runs on,
 * so it only makes sense once that is known.
 */
export function MemoryStructureField({ port, path }: FieldProps) {
  const { implementation } = usePortBinding();
  const client = useServiceClient('rekuest');
  const { value, onChange } = usePortField(path);
  const identifier = port.identifier ?? '';

  const load = React.useCallback(
    async ({ search, ids, limit, offset }: PickerRequest): Promise<StructureOption[]> => {
      if (!client) return [];
      const { data } = await client.query<SearchMemoryDrawerQuery, SearchMemoryDrawerQueryVariables>({
        query: SearchMemoryDrawerDocument,
        variables: {
          search: ids ? undefined : search,
          values: ids,
          implementation: ids ? undefined : implementation,
          identifier: identifier || undefined,
          pagination: ids ? { limit: ids.length, offset: 0 } : { limit, offset },
        },
        fetchPolicy: 'no-cache',
      });
      return (data?.options ?? []).map((option) => ({ value: option.value, label: option.label || option.value }));
    },
    [client, implementation, identifier],
  );

  if (!implementation) return <Notice>Pick which agent runs this first: this is something it holds in memory.</Notice>;

  return (
    <StructurePickerControl
      value={(value as StructureValue | null | undefined)?.object ?? undefined}
      onChange={(id) => onChange(id ? ({ __identifier: identifier, object: id } satisfies StructureValue) : null)}
      noun={identifier ? structureKindName(identifier).toLowerCase() : 'drawer'}
      load={load}
    />
  );
}
