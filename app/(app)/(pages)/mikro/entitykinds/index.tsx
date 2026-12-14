import { MikroRow } from '@/components/mikro/MikroRow';
import { Chips, PagedList } from '@/components/mikro/PagedList';
import { describeEntityKind } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import { GetEntityKindsDocument, KindCategory, type ListEntityKindFragment } from '@/lib/mikro/api/graphql';
import * as React from 'react';

/** Kinds of things; reagents apart, as orkestrator lists them on their own page. */
const VIEWS = [
  { key: 'all', label: 'All', filters: { category: [KindCategory.Specimen, KindCategory.Structure] } },
  { key: 'specimen', label: 'Specimens', filters: { category: [KindCategory.Specimen] } },
  { key: 'structure', label: 'Structures', filters: { category: [KindCategory.Structure] } },
  { key: 'reagent', label: 'Reagents', filters: { category: [KindCategory.Reagent] } },
] as const;

export default function EntityKindsScreen() {
  const [view, setView] = React.useState<(typeof VIEWS)[number]['key']>('all');
  const active = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  return (
    <MikroScreen>
      <Chips options={VIEWS} active={view} onSelect={setView} />
      <PagedList<ListEntityKindFragment>
        key={view}
        document={GetEntityKindsDocument}
        field="entityKinds"
        filters={active.filters}
        ordering={[{ label: 'ASC' }]}
        renderItem={(kind) => <MikroRow {...describeEntityKind(kind)} />}
        what="kinds"
        empty={{ title: 'No kinds', description: 'Kinds of things (Animal, Slice, Cell) are made on the desktop.' }}
      />
    </MikroScreen>
  );
}
