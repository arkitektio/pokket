import { DockSpacer } from '@/components/navigation/DockSpacer';
import { MikroRow } from '@/components/mikro/MikroRow';
import { SnapshotImage } from '@/components/mikro/SnapshotImage';
import { describeArrayDataset, describeFolder } from '@/components/mikro/rows';
import { MikroScreen } from '@/components/mikro/states';
import {
  HomeEmpty,
  HomeError,
  HomeLoading,
  HomeSection,
  HomeSectionHeading,
  ModuleHome,
} from '@/components/navigation/ModuleHome';
import { Text } from '@/components/ui/text';
import { useMikroAcquiredQuery, useMikroHomeQuery, type MikroAcquiredQuery } from '@/lib/mikro/api/graphql';
import { acquiredAt, dayTitle, groupAcquired, timeLabel, type AcquiredRange } from '@/lib/mikro/home/acquired';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Link, type Href } from 'expo-router';
import * as React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

type Dataset = MikroAcquiredQuery['arrayDatasets'][number];

const RANGES: { key: AcquiredRange; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
];

/** When, as the feed says it: the time today, the day and time before. */
function whenLabel(dataset: Dataset, now: Date) {
  const date = acquiredAt(dataset);
  const day = dayTitle(date, now);
  return day === 'Today' ? timeLabel(date) : `${day}, ${timeLabel(date)}`;
}

/** The newest acquisition, big: what was just recorded is what one opens Mikro for. */
function Latest({ dataset, now }: { dataset: Dataset; now: Date }) {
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
              {[whenLabel(dataset, now), row.detail].filter(Boolean).join(' · ')}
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

function RangeChips({ range, onChange }: { range: AcquiredRange; onChange: (range: AcquiredRange) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4">
      {RANGES.map(({ key, label }) => {
        const on = key === range;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            className={`h-9 justify-center rounded-full border px-4 active:opacity-70 ${
              on ? 'border-primary bg-primary' : 'border-border bg-card'
            }`}
          >
            <Text className={`text-sm font-medium ${on ? 'text-primary-foreground' : 'text-foreground'}`}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Everything else acquired, by day, in a grid of pictures. */
function Feed({
  query: { data, loading, error, refetch },
  range,
  onRange,
  now,
}: {
  query: ReturnType<typeof useMikroAcquiredQuery>;
  range: AcquiredRange;
  onRange: (range: AcquiredRange) => void;
  now: Date;
}) {
  if (!data) {
    if (loading) return <HomeLoading />;
    return <HomeError what="mikro" error={error ?? { message: 'No answer from mikro.' }} onRetry={() => void refetch()} />;
  }
  const roots = data.arrayDatasets.filter((dataset) => dataset.isLineageRoot);
  if (!roots.length) {
    return <HomeEmpty title="Nothing acquired yet">Acquire or upload data from the desktop and it shows up here.</HomeEmpty>;
  }
  const { days } = groupAcquired(roots, range, now);
  return (
    <View className="gap-4">
      <RangeChips range={range} onChange={onRange} />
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

function Pinned({ query: { data } }: { query: ReturnType<typeof useMikroHomeQuery> }) {
  if (!data?.pinned.length) return null;
  return (
    <HomeSection title="Pinned folders" more="/mikro/folders">
      <View className="border-t border-border">
        {data.pinned.map((folder) => (
          <MikroRow key={folder.id} {...describeFolder(folder)} />
        ))}
      </View>
    </HomeSection>
  );
}

/**
 * Mikro's front door, about what the instruments acquired: the newest
 * acquisition big, Mikro's pages, then the rest by day, then pinned folders.
 */
function HomeContent() {
  const colors = useThemeColors();
  const acquired = useMikroAcquiredQuery({ fetchPolicy: 'cache-and-network' });
  const home = useMikroHomeQuery({ fetchPolicy: 'cache-and-network' });
  const [range, setRange] = React.useState<AcquiredRange>('all');
  const [refreshing, setRefreshing] = React.useState(false);
  // "Today" is when the page was opened or last pulled down.
  const [now, setNow] = React.useState(() => new Date());
  const refresh = async () => {
    setRefreshing(true);
    setNow(new Date());
    try {
      await Promise.all([acquired.refetch(), home.refetch()]);
    } catch {
      // The error shows on the page.
    } finally {
      setRefreshing(false);
    }
  };

  const roots = acquired.data?.arrayDatasets.filter((dataset) => dataset.isLineageRoot) ?? [];
  const { latest } = groupAcquired(roots, 'all', now);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="pb-10"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
    >
      <ModuleHome
        moduleKey="mikro"
        description="What your instruments acquired, newest first."
        lead={latest ? <Latest dataset={latest} now={now} /> : undefined}
      >
        <Feed query={acquired} range={range} onRange={setRange} now={now} />
        <Pinned query={home} />
      </ModuleHome>
      <DockSpacer />
    </ScrollView>
  );
}

export default function MikroScreenHome() {
  return (
    <MikroScreen>
      <HomeContent />
    </MikroScreen>
  );
}
