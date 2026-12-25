import { HomeEmpty, HomeError, HomeSectionHeading } from '@/components/navigation/ModuleHome';
import { PagedFooter } from '@/components/ui/paged-footer';
import { Text } from '@/components/ui/text';
import { useMikroHomeQuery } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import { rowsOf, type HomeRow } from '@/lib/mikro/home/roots';
import { useHomeRoots } from '@/lib/mikro/home/useHomeRoots';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Folder, Search, X } from 'lucide-react-native';
import * as React from 'react';
import { FlatList, type ListRenderItem, Pressable, RefreshControl, TextInput, View } from 'react-native';
import { CardSkeleton, HomeCardView } from './HomeCardView';
import { useHomeFilters } from './useHomeFilters';

const keyOf = (row: HomeRow) => row.key;

const renderRow: ListRenderItem<HomeRow> = ({ item }) => (
  <View className="flex-row gap-2.5 px-4 pb-2.5">
    {item.cards.map((card) => (
      <HomeCardView key={card.key} card={card} />
    ))}
    {/* One alone keeps its column's width. */}
    {!item.wide && item.cards.length === 1 ? <View className="flex-1" /> : null}
  </View>
);

/** The folders pinned to the home page, one tap away. */
function PinnedFolders() {
  const colors = useThemeColors();
  const { data } = useMikroHomeQuery({ fetchPolicy: 'cache-and-network' });
  if (!data?.pinned.length) return null;
  return (
    <View className="px-4">
      <HomeSectionHeading inset={false} more="/mikro/folders">
        Pinned folders
      </HomeSectionHeading>
      <View className="flex-row flex-wrap gap-1.5">
        {data.pinned.map((folder) => (
          <Pressable
            key={folder.id}
            onPress={() => showDetail(mikroRoute.folder(folder.id))}
            accessibilityRole="link"
            className="h-9 max-w-full flex-row items-center gap-1.5 rounded-full border border-border/60 bg-card px-3 active:opacity-60"
          >
            <Folder size={14} color={colors.primary} />
            <Text numberOfLines={1} className="shrink text-sm text-foreground">
              {folder.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * Mikro's home, as orkestrator's: the newest data, twelve at a time as it is
 * scrolled, narrowed by a name and by the filters in the dock's tray. It is
 * the page's own scroll, so only the cards in view are drawn; `header` is
 * what the page has above it.
 */
export function RecentData({ header, shown }: { header: React.ReactNode; shown: boolean }) {
  const colors = useThemeColors();
  const home = useHomeFilters(shown);
  const recent = useHomeRoots(home.filters);
  const rows = React.useMemo(() => rowsOf(recent.cards), [recent.cards]);
  const waiting = recent.loading || (recent.settling && !rows.length);

  const top = (
    <View className="gap-5 pb-3 pt-4">
      {header}
      <PinnedFolders />
      <View className="gap-2.5 px-4">
        <View className="h-11 flex-row items-center gap-2 rounded-full border border-border bg-card px-3.5">
          <Search size={16} color={colors.mutedForeground} />
          <TextInput
            value={home.search}
            onChangeText={home.setSearch}
            placeholder="Search by name…"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Search recent data by name"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={{ color: colors.foreground }}
            className="flex-1 py-0 text-[15px]"
          />
          {home.search ? (
            <Pressable hitSlop={10} onPress={() => home.setSearch('')} accessibilityRole="button" accessibilityLabel="Clear the search">
              <X size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
        {home.chips.length ? (
          <View className="flex-row flex-wrap items-center gap-1.5">
            {home.chips.map((chip) => (
              <Pressable
                key={chip.key}
                onPress={chip.clear}
                accessibilityRole="button"
                accessibilityLabel={`Drop ${chip.label}`}
                className="h-8 max-w-full flex-row items-center gap-1.5 rounded-full border border-primary/35 bg-primary/15 px-3 active:opacity-60"
              >
                <Text numberOfLines={1} className="shrink text-xs font-medium text-foreground">
                  {chip.label}
                </Text>
                <X size={12} color={colors.mutedForeground} />
              </Pressable>
            ))}
            <Pressable onPress={home.clear} accessibilityRole="button" hitSlop={6} className="px-2 active:opacity-60">
              <Text className="text-xs text-muted-foreground">Clear all</Text>
            </Pressable>
          </View>
        ) : null}
        {home.imagesOnly ? <Text className="text-xs text-muted-foreground">Only images and the files they came from are listed.</Text> : null}
        <HomeSectionHeading inset={false}>{home.active ? 'Matching data' : 'Recent data'}</HomeSectionHeading>
      </View>
      {recent.error ? <HomeError what="the recent data" error={recent.error} onRetry={recent.retry} /> : null}
    </View>
  );

  const empty = waiting ? (
    <View className="gap-2.5 px-4">
      {[0, 1].map((row) => (
        <View key={row} className="flex-row gap-2.5">
          <CardSkeleton />
          <CardSkeleton />
        </View>
      ))}
    </View>
  ) : recent.error ? null : home.active ? (
    <HomeEmpty title="Nothing matches these filters">
      {home.recorded ? 'Data whose recording nobody described is not found. ' : ''}Drop one, or clear them all.
    </HomeEmpty>
  ) : (
    <HomeEmpty title="No data yet">Acquire or upload data from the desktop and it shows up here.</HomeEmpty>
  );

  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={keyOf}
        renderItem={renderRow}
        ListHeaderComponent={top}
        ListEmptyComponent={empty ?? undefined}
        ListFooterComponent={<PagedFooter loadingMore={recent.loadingMore} moreFailed={recent.moreFailed} retry={recent.retry} />}
        onEndReached={recent.onEndReached}
        onEndReachedThreshold={0.8}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        style={{ opacity: recent.settling && rows.length ? 0.5 : 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={recent.refreshing} onRefresh={() => void recent.refresh()} tintColor={colors.primary} />}
      />
      {home.sheet}
    </>
  );
}
