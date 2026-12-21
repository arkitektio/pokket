import { EntityCard } from '@/components/mikro/knowledge/KnowledgeCards';
import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { PagedList } from '@/components/mikro/PagedList';
import { Text } from '@/components/ui/text';
import { useDockAction, useDockFilters } from '@/lib/dock';
import { scanRoute } from '@/lib/mikro/codes';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ScanLine, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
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
  const colors = useThemeColors();
  useDockFilters([
    { kind: 'one', key: 'category', label: 'Category', options: VIEWS.map(({ key, label }) => ({ key, label })), value: view, onChange: (key) => setView(key as typeof view) },
  ]);
  const filters = { ...active.filters, ...(kind ? { kind } : {}), ...(search ? { search } : {}) };

  useDockAction({ label: 'Scan', icon: ScanLine, run: () => showPage(scanRoute()) });

  return (
    <MikroScreen>
      <SearchField placeholder="Search entities" onSearch={setSearch} />
      {kind ? (
        // Where you came from (a kind's page), not a filter you set: it stays on the page, one tap lets go of it.
        <View className="flex-row px-4 pb-2">
          <Pressable
            onPress={() => router.setParams({ kind: '', kindLabel: '' })}
            className="h-9 flex-row items-center gap-2 rounded-full border border-primary/35 bg-primary/15 px-3.5"
          >
            <Text className="text-sm font-medium text-foreground">Kind: {params.kindLabel ?? 'one'}</Text>
            <X size={14} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : null}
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
