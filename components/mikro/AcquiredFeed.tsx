import { SnapshotImage } from '@/components/mikro/SnapshotImage';
import { describeArrayDataset } from '@/components/mikro/rows';
import { HomeEmpty, HomeError, HomeLoading, HomeSectionHeading } from '@/components/navigation/ModuleHome';
import { Text } from '@/components/ui/text';
import { useDockFilters } from '@/lib/dock';
import { useMikroAcquiredQuery, type MikroAcquiredQuery } from '@/lib/mikro/api/graphql';
import { acquiredAt, dayTitle, groupAcquired, timeLabel, type AcquiredRange } from '@/lib/mikro/home/acquired';
import { Link, type Href } from 'expo-router';
import * as React from 'react';
import { Pressable, View } from 'react-native';

type Dataset = MikroAcquiredQuery['arrayDatasets'][number];

const RANGES: { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
];

/** When, as the feed says it: the time today, the day and time before. */
function whenLabel(dataset: Dataset, today: Date) {
  const date = acquiredAt(dataset);
  const day = dayTitle(date, today);
  return day === 'Today' ? timeLabel(date) : `${day}, ${timeLabel(date)}`;
}

/** The newest acquisition, big: what was just recorded is what one opens Mikro for. */
function Latest({ dataset, today }: { dataset: Dataset; today: Date }) {
  const row = describeArrayDataset(dataset);
  return (
    <View className="px-4">
      <HomeSectionHeading inset={false}>Latest acquisition</HomeSectionHeading>
      <Link href={row.href as Href} asChild>
        <Pressable className="overflow-hidden rounded-2xl border border-border bg-card active:opacity-80">
          <SnapshotImage snapshot={row.snapshot} icon={row.icon} width="100%" height={200} radius={0} />
          <View className="gap-1 px-4 py-3">
            <Text numberOfLines={1} className="text-lg font-semibold text-foreground">
              {row.title}
            </Text>
            <Text numberOfLines={1} className="text-sm text-muted-foreground">
              {[whenLabel(dataset, today), row.detail].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Pressable>
      </Link>
    </View>
  );
}

/** One acquisition in a day's grid: its picture, name and time. */
function Tile({ dataset }: { dataset: Dataset }) {
  const row = describeArrayDataset(dataset);
  return (
    <Link href={row.href as Href} asChild>
      <Pressable className="w-[48%] gap-1.5 active:opacity-70">
        <SnapshotImage snapshot={row.snapshot} icon={row.icon} width="100%" height={120} />
        <Text numberOfLines={1} className="text-sm font-medium text-foreground">
          {row.title}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {[timeLabel(acquiredAt(dataset)), row.detail].filter(Boolean).join(' · ')}
        </Text>
      </Pressable>
    </Link>
  );
}

/**
 * What the instruments acquired, for Mikro's home (its page and its page of
 * Home): the newest acquisition big, then the rest by day in a grid of
 * pictures. The range (All, Today, This week) is a filter in the dock's tray
 * while `filters` is on: off on Home while another module's page is shown.
 */
export function AcquiredFeed({
  query: { data, loading, error, refetch },
  today,
  filters,
}: {
  query: ReturnType<typeof useMikroAcquiredQuery>;
  today: Date;
  filters: boolean;
}) {
  const [range, setRange] = React.useState<AcquiredRange>('all');
  useDockFilters(
    filters ? [{ kind: 'one', key: 'range', label: 'Acquired', options: RANGES, value: range, onChange: (key) => setRange(key as AcquiredRange) }] : null,
  );
  if (!data) {
    if (loading) return <HomeLoading />;
    return <HomeError what="mikro" error={error ?? { message: 'No answer from mikro.' }} onRetry={() => void refetch()} />;
  }
  const roots = data.arrayDatasets.filter((dataset) => dataset.isLineageRoot);
  if (!roots.length) {
    return <HomeEmpty title="Nothing acquired yet">Acquire or upload data from the desktop and it shows up here.</HomeEmpty>;
  }
  const { latest, days } = groupAcquired(roots, range, today);
  return (
    <View className="gap-6">
      {latest ? <Latest dataset={latest} today={today} /> : null}
      {days.length ? (
        days.map((day) => (
          <View key={day.key} className="px-4">
            <HomeSectionHeading inset={false} more={day === days[0] ? '/mikro/arraydatasets' : undefined}>
              {day.title}
            </HomeSectionHeading>
            <View className="flex-row flex-wrap justify-between gap-y-4">
              {day.items.map((dataset) => (
                <Tile key={dataset.id} dataset={dataset} />
              ))}
            </View>
          </View>
        ))
      ) : (
        <HomeEmpty title={range === 'all' ? 'Nothing else acquired' : 'Nothing else in this range'}>
          {range === 'all' ? undefined : 'Pick All to see older acquisitions.'}
        </HomeEmpty>
      )}
    </View>
  );
}

