import { MikroRow } from '@/components/mikro/MikroRow';
import { PagedList } from '@/components/mikro/PagedList';
import { useRecordedFilter } from '@/components/mikro/recording/RecordedFilter';
import { describeArrayDataset } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import { Text } from '@/components/ui/text';
import { GetArrayDatasetsDocument, type ListArrayDatasetFragment } from '@/lib/mikro/api/graphql';
import { useDockFilters } from '@/lib/dock';
import { usePageTitle } from '@/lib/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** Orkestrator opens on "acquired only" too: what a pipeline derived is reached from its source. */
const VIEWS = [
  { key: 'acquired', label: 'Acquired', filters: { notDerived: true } },
  { key: 'pictured', label: 'With a picture', filters: { hasDefaultScene: true } },
  { key: 'all', label: 'All', filters: {} },
] as const;

/**
 * The datasets: roots first ("Acquired"), or (`?derivedFrom=`, from a
 * dataset's "Show derived") what was computed from one of them.
 */
export default function ArrayDatasetsScreen() {
  const colors = useThemeColors();
  const params = useLocalSearchParams<{ derivedFrom?: string; fromLabel?: string }>();
  const [view, setView] = React.useState<(typeof VIEWS)[number]['key']>('acquired');
  const active = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  const from = params.derivedFrom;
  const recorded = useRecordedFilter();
  usePageTitle(from ? `Derived from ${params.fromLabel ?? 'a dataset'}` : null);
  useDockFilters(
    from
      ? null
      : [
          { kind: 'one', key: 'view', label: 'Show', options: VIEWS.map(({ key, label }) => ({ key, label })), value: view, onChange: (key) => setView(key as typeof view) },
          recorded.filter,
        ],
  );
  return (
    <MikroScreen>
      {from ? (
        <View className="flex-row px-4 pb-2">
          <Pressable
            onPress={() => router.setParams({ derivedFrom: undefined, fromLabel: undefined })}
            className="h-9 flex-row items-center gap-2 rounded-full border border-primary/35 bg-primary/15 px-3.5"
          >
            <Text className="text-sm font-medium text-foreground">Derived from {params.fromLabel ?? 'a dataset'}</Text>
            <X size={14} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : null}
      <PagedList<ListArrayDatasetFragment>
        key={from ? `from:${from}` : `${view}:${JSON.stringify(recorded.read ?? null)}`}
        document={GetArrayDatasetsDocument}
        field="arrayDatasets"
        filters={from ? { derivedFrom: from } : { ...active.filters, ...(recorded.read ? { read: recorded.read } : {}) }}
        ordering={[{ createdAt: 'DESC' }]}
        renderItem={(dataset) =>
          // "Acquired" is roots only; the server's filter lets a few derived ones through.
          !from && view === 'acquired' && !dataset.isLineageRoot ? <></> : <MikroRow {...describeArrayDataset(dataset)} />
        }
        what="datasets"
        empty={{ title: 'No datasets', description: from ? 'Nothing was computed from it yet.' : recorded.read ? 'Nothing was recorded like this. Data whose recording nobody described is not found.' : 'Images and volumes show up here once something is uploaded or acquired.' }}
      />
      {recorded.sheet}
    </MikroScreen>
  );
}
