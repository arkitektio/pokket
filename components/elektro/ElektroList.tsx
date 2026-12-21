import { MikroRow } from '@/components/mikro/MikroRow';
import { PagedList } from '@/components/mikro/PagedList';
import { useQuery } from '@/lib/elektro/funcs';
import type { DocumentNode } from 'graphql';
import * as React from 'react';
import { ElektroScreen } from './states';

type Row = { href: string; icon: React.ComponentProps<typeof MikroRow>['icon']; title: string; detail?: string };

/** One of elektro's list pages, newest first: mikro's `PagedList` asking elektro. */
export function ElektroList<T extends { id: string }>({
  document,
  field,
  describe,
  what,
  empty,
}: {
  /** One of elektro's `List…($pagination, $filters, $ordering)` queries. */
  document: DocumentNode;
  field: string;
  describe: (item: T) => Row;
  what: string;
  empty: { title: string; description: string };
}) {
  return (
    <ElektroScreen>
      <PagedList<T>
        document={document}
        field={field}
        query={useQuery}
        ordering={[{ createdAt: 'DESC' }]}
        renderItem={(item) => <MikroRow {...describe(item)} />}
        what={what}
        empty={empty}
      />
    </ElektroScreen>
  );
}
