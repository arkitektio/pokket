import { MikroMissing, MikroScreen } from '@/components/mikro/states';
import { TableSheet } from '@/components/mikro/tables/TableSheet';
import { Text } from '@/components/ui/text';
import { useDatalayer } from '@/lib/datalayer/useDatalayer';
import { useGetBlokTableQuery, useGetTableDatasetQuery } from '@/lib/mikro/api/graphql';
import { useMikroClient } from '@/lib/mikro/media/useMediaUrl';
import { tableReader } from '@/lib/mikro/tables/parquet';
import { usePageTitle } from '@/lib/navigation';
import { useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { View } from 'react-native';

/**
 * A table dataset is its rows, as on orkestrator's page: its name and what
 * it is, then the sheet (`TableSheet`), read from its parquet on the phone.
 */
function Body({ id }: { id: string }) {
  const detail = useGetTableDatasetQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const blok = useGetBlokTableQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const dataset = detail.data?.tableDataset;
  const table = blok.data?.tableDataset;
  usePageTitle(dataset?.name ?? table?.name ?? null);

  const client = useMikroClient();
  const datalayer = useDatalayer();
  const reader = React.useMemo(() => (table && datalayer ? tableReader(table, client, datalayer) : null), [table, client, datalayer]);

  if (!table) return <MikroMissing loading={blok.loading} error={blok.error} what="table" />;
  return (
    <View className="flex-1 pt-3">
      <View className="px-4 pb-3">
        <Text numberOfLines={2} className="text-xl font-bold text-foreground">
          {dataset?.name ?? table.name}
        </Text>
        {dataset?.description ? (
          <Text numberOfLines={2} className="mt-0.5 text-sm text-muted-foreground">
            {dataset.description}
          </Text>
        ) : null}
      </View>
      {datalayer ? (
        <TableSheet table={table} reader={reader} />
      ) : (
        <Text className="px-4 text-sm text-muted-foreground">This deployment has no datalayer to read the table&apos;s rows from.</Text>
      )}
      <View className="h-2" />
    </View>
  );
}

export default function TableDatasetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <MikroScreen>
      <Body id={id} />
    </MikroScreen>
  );
}
