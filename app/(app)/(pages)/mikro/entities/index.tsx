import { EntityCard } from '@/components/mikro/knowledge/KnowledgeCards';
import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { Chips, PagedList } from '@/components/mikro/PagedList';
import { MikroScreen } from '@/components/mikro/states';
import { GetEntitiesDocument, KindCategory, type ListEntityFragment } from '@/lib/mikro/api/graphql';
import { router, useLocalSearchParams } from 'expo-router';
import * as React from 'react';

/** orkestrator's category pill: one tap tells specimens from structures and reagents. */
const VIEWS = [
  { key: 'all', label: 'All', filters: {} },
  { key: 'specimen', label: 'Specimens', filters: { category: [KindCategory.Specimen] } },
  { key: 'structure', label: 'Structures', filters: { category: [KindCategory.Structure] } },
  { key: 'reagent', label: 'Reagents', filters: { category: [KindCategory.Reagent] } },
] as const;

/**
 * Things in the world, as cards two to a row: searched, by category, and of
 * one kind when a kind's page sent you here (`?kind=&kindLabel=`, a chip
 * that lets go of it).
 */
export default function EntitiesScreen() {
  const params = useLocalSearchParams<{ kind?: string; kindLabel?: string }>();
  const [view, setView] = React.useState<(typeof VIEWS)[number]['key']>('all');
  const [search, setSearch] = React.useState('');
  const kind = params.kind || null;
  const active = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  const options = kind ? [{ key: 'kind' as const, label: `Kind: ${params.kindLabel ?? 'one'}  ✕` }, ...VIEWS] : VIEWS;
  const filters = { ...active.filters, ...(kind ? { kind } : {}), ...(search ? { search } : {}) };

  return (
    <MikroScreen>
      <SearchField placeholder="Search entities" onSearch={setSearch} />
      <Chips
        options={options}
        active={kind ? 'kind' : view}
        onSelect={(key) => {
          if (key === 'kind') router.setParams({ kind: '', kindLabel: '' });
          else setView(key);
        }}
      />
      <PagedList<ListEntityFragment>
        key={`${view}|${kind}|${search}`}
        document={GetEntitiesDocument}
        field="entities"
        filters={filters}
        ordering={[{ createdAt: 'DESC' }]}
        columns={2}
        renderItem={(entity) => <EntityCard entity={entity} />}
        what="entities"
        empty={
          search
            ? { title: 'Nothing matches', description: `No entity matches “${search}”.` }
            : { title: 'No entities', description: 'Animals, slices and cells show up here once someone records them.' }
        }
      />
    </MikroScreen>
  );
}
