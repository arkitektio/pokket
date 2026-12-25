import { Whole } from '@/components/mikro/recording/DatasetRecording';
import { MikroMissing, MikroScreen } from '@/components/mikro/states';
import { TableSheet } from '@/components/mikro/tables/TableSheet';
import { Text } from '@/components/ui/text';
import { useDatalayer } from '@/lib/datalayer/useDatalayer';
import { useGetBlokTableQuery, useGetTableDatasetQuery } from '@/lib/mikro/api/graphql';
import { useMikroClient } from '@/lib/mikro/media/useMediaUrl';
import { useTableRecording } from '@/lib/mikro/recording/useRecording';
import { tableReader } from '@/lib/mikro/tables/parquet';
import { useDockInset } from '@/lib/dock';
import { usePageTitle } from '@/lib/navigation';
import { useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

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

  // A table an instrument recorded, a row per event, also says how.
  const recorded = useTableRecording(id);
  const [shown, setShown] = React.useState<'rows' | 'recording'>('rows');
  const inset = useDockInset();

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
        {recorded ? (
          <View className="mt-3 flex-row gap-1.5">
            {(['rows', 'recording'] as const).map((one) => (
              <Pressable
                key={one}
                onPress={() => setShown(one)}
                accessibilityRole="tab"
                accessibilityState={{ selected: shown === one }}
                className={`rounded-full px-3.5 py-1.5 active:opacity-60 ${shown === one ? 'bg-primary' : 'bg-muted'}`}
              >
                <Text className={`text-sm ${shown === one ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{one === 'rows' ? 'Rows' : 'Recording'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      {recorded && shown === 'recording' ? (
        <ScrollView className="flex-1" contentContainerStyle={{ gap: 12, paddingHorizontal: 12, paddingBottom: inset }}>
          <Whole dataset={recorded} />
        </ScrollView>
      ) : datalayer ? (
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
