import { DockSpacer } from '@/components/navigation/DockSpacer';
import { usePageTitle } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useQuery as useMikroQuery } from '@/lib/mikro/funcs';
import type { DocumentNode } from 'graphql';
import { useLocalSearchParams } from 'expo-router';
import * as React from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { MikroMissing, MikroScreen } from './states';

/**
 * The frame of a mikro detail page: the object by the id in the route, its
 * name as the page's title, pull to refresh, and the loading and not-found states.
 */
export function DetailPage<TData, TItem>({
  document,
  pick,
  title,
  what,
  hero,
  children,
  query = useMikroQuery,
  screen: Screen = MikroScreen,
}: {
  /** One of mikro's `Get…($id)` queries (or another service's, with its `query`). */
  document: DocumentNode;
  /** The service's `useQuery` (its `lib/<service>/funcs`); mikro's by default. */
  query?: typeof useMikroQuery;
  /** The frame that guards the service; `MikroScreen` by default. */
  screen?: React.ComponentType<{ children: React.ReactNode }>;
  pick: (data: TData) => TItem | null | undefined;
  title: (item: TItem) => string;
  what: string;
  /** Above the scrolling part: for what takes its own gestures, like a scene. */
  hero?: (item: TItem) => React.ReactNode;
  children: (item: TItem) => React.ReactNode;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <Body id={id} document={document} pick={pick} title={title} what={what} hero={hero} query={query}>
        {children}
      </Body>
    </Screen>
  );
}

function Body<TData, TItem>({
  id,
  document,
  pick,
  title,
  what,
  hero,
  children,
  query: useQuery,
}: {
  id: string;
  /** One of mikro's `Get…($id)` queries. */
  document: DocumentNode;
  query: typeof useMikroQuery;
  pick: (data: TData) => TItem | null | undefined;
  title: (item: TItem) => string;
  what: string;
  hero?: (item: TItem) => React.ReactNode;
  children: (item: TItem) => React.ReactNode;
}) {
  const colors = useThemeColors();
  const { data, loading, error, refetch } = useQuery<TData>(document, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const item = data ? pick(data) : null;
  usePageTitle(item ? title(item) : null);
  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      // What was loaded stays on screen.
    } finally {
      setRefreshing(false);
    }
  };

  if (!item) return <MikroMissing loading={loading} error={error} what={what} />;
  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />;
  if (hero) {
    return (
      <HeroScroll hero={hero(item)} refreshControl={refreshControl}>
        {children(item)}
      </HeroScroll>
    );
  }
  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ paddingBottom: 40 }} refreshControl={refreshControl}>
      {children(item)}
      <DockSpacer />
    </ScrollView>
  );
}

/**
 * A hero over the top of the page that goes as the page scrolls up and is
 * back at the top. It floats over the scroll view instead of scrolling in
 * it, so a scene keeps its own gestures.
 */
function HeroScroll({
  hero,
  refreshControl,
  children,
}: {
  hero: React.ReactNode;
  refreshControl: React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
  children: React.ReactNode;
}) {
  const [height, setHeight] = React.useState(0);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const shift = useAnimatedStyle(() => {
    const y = scrollY.get();
    return {
      transform: [{ translateY: -Math.max(0, y) }],
      opacity: height ? interpolate(y, [0, height * 0.8], [1, 0], Extrapolation.CLAMP) : 1,
    };
  });
  return (
    <View className="flex-1 overflow-hidden bg-background">
      <Animated.ScrollView
        className="flex-1"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: height, paddingBottom: 40 }}
        refreshControl={React.cloneElement(refreshControl, { progressViewOffset: height })}
      >
        {children}
        <DockSpacer />
      </Animated.ScrollView>
      <Animated.View
        style={shift}
        onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}
        className="absolute left-0 right-0 top-0"
      >
        {hero}
      </Animated.View>
    </View>
  );
}
