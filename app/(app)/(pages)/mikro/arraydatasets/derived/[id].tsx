import { MikroRow } from '@/components/mikro/MikroRow';
import { PagedList } from '@/components/mikro/PagedList';
import { describeArrayDataset } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import { GetArrayDatasetsDocument, type ListArrayDatasetFragment, useGetArrayDatasetQuery } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { usePageTitle } from '@/lib/navigation';
import { usePageContext } from '@/lib/pageContext';
import { useLocalSearchParams } from 'expo-router';
import { Database } from 'lucide-react-native';
import * as React from 'react';

/**
 * What was computed from one dataset (its deconvolutions, segmentations,
 * projections), newest first: a dataset's "Show derived". A page of its own,
 * by the source's id, rather than the datasets list with a filter in its query.
 */
export default function DerivedDatasetsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const source = useGetArrayDatasetQuery({ variables: { id }, fetchPolicy: 'cache-first' }).data?.arrayDataset;
  usePageTitle(source ? `Derived from ${source.name}` : 'Derived');
  usePageContext({
    kind: 'Derived',
    title: source?.name ?? null,
    actions: [{ key: 'source', label: source?.name ?? 'Its source', description: 'What these were computed from', icon: Database, route: mikroRoute.arrayDataset(id) }],
  });
  return (
    <MikroScreen>
      <PagedList<ListArrayDatasetFragment>
        key={id}
        document={GetArrayDatasetsDocument}
        field="arrayDatasets"
        filters={{ derivedFrom: id }}
        ordering={[{ createdAt: 'DESC' }]}
        renderItem={(dataset) => <MikroRow {...describeArrayDataset(dataset)} />}
        what="datasets"
        empty={{ title: 'Nothing derived', description: 'Nothing was computed from it yet.' }}
      />
    </MikroScreen>
  );
}
