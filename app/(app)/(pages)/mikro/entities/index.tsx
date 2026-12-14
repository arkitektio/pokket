import { MikroRow } from '@/components/mikro/MikroRow';
import { Chips, PagedList } from '@/components/mikro/PagedList';
import { describeEntity } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import { GetEntitiesDocument, KindCategory, type ListEntityFragment } from '@/lib/mikro/api/graphql';
import * as React from 'react';

/** orkestrator's category pill: one tap tells specimens from structures and reagents. */
const VIEWS = [
  { key: 'all', label: 'All', filters: {} },
  { key: 'specimen', label: 'Specimens', filters: { category: [KindCategory.Specimen] } },
  { key: 'structure', label: 'Structures', filters: { category: [KindCategory.Structure] } },
  { key: 'reagent', label: 'Reagents', filters: { category: [KindCategory.Reagent] } },
] as const;

export default function EntitiesScreen() {
  const [view, setView] = React.useState<(typeof VIEWS)[number]['key']>('all');
  const active = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  return (
    <MikroScreen>
      <Chips options={VIEWS} active={view} onSelect={setView} />
      <PagedList<ListEntityFragment>
        key={view}
        document={GetEntitiesDocument}
        field="entities"
        filters={active.filters}
        ordering={[{ createdAt: 'DESC' }]}
        renderItem={(entity) => <MikroRow {...describeEntity(entity)} />}
        what="entities"
        empty={{ title: 'No entities', description: 'Animals, slices and cells show up here once someone records them.' }}
      />
    </MikroScreen>
  );
}
