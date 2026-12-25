import { MikroRow } from '@/components/mikro/MikroRow';
import { PagedList } from '@/components/mikro/PagedList';
import { useRecordedFilter } from '@/components/mikro/recording/RecordedFilter';
import { describeTableDataset } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import { useDockFilters } from '@/lib/dock';
import { GetTableDatasetsDocument, type ListTableDatasetFragment } from '@/lib/mikro/api/graphql';

export default function TableDatasetsScreen() {
  const recorded = useRecordedFilter();
  useDockFilters([recorded.filter]);
  return (
    <MikroScreen>
      <PagedList<ListTableDatasetFragment>
        key={JSON.stringify(recorded.read ?? null)}
        filters={recorded.read ? { read: recorded.read } : undefined}
        document={GetTableDatasetsDocument}
        field="tableDatasets"
        ordering={[{ createdAt: 'DESC' }]}
        renderItem={(item) => <MikroRow {...describeTableDataset(item)} />}
        what="tables"
        empty={{ title: 'No tables', description: recorded.read ? 'Nothing was recorded like this. Tables whose recording nobody described are not found.' : 'Measurement tables show up here.' }}
      />
      {recorded.sheet}
    </MikroScreen>
  );
}
