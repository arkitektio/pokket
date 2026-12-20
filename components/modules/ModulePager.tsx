import { ModuleView } from '@/components/modules/ModuleViews';
import { ReorderModules } from '@/components/modules/ReorderModules';
import { SearchPill } from '@/components/navigation/SearchPill';
import { Aurora } from '@/components/ui/aurora';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { useDockStore } from '@/lib/dock';
import { useMeQuery, useMyOrganizationQuery } from '@/lib/lok/api/graphql';
import { type ModuleDecl } from '@/lib/modules/catalog';
import { NamedIcon } from '@/lib/modules/registry';
import { type AvailableModule, useAvailableModules } from '@/lib/modules/useAvailableModules';
import { enterRise, selectHaptic } from '@/lib/motion';
import { switchPlace } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronRight, Menu } from 'lucide-react-native';
import * as React from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const homeOf = (module: ModuleDecl) => module.navLinks.find((l) => l.home)?.route ?? module.route;

function Greeting() {
  const { data } = useMeQuery({});
  const { data: org } = useMyOrganizationQuery();
  const organization = org?.mycontext?.organization;
  const hour = new Date().getHours();
  const part = hour < 5 ? 'evening' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  return (
    <View>
      <Text className="text-sm text-muted-foreground">
        Good {part}
        {data?.me?.username ? `, ${data.me.username}` : ''}
      </Text>
      <Text className="text-3xl font-bold tracking-tight text-foreground">
        {organization?.profile?.name ?? organization?.slug ?? 'Home'}
      </Text>
    </View>
  );
}

/** Home's first page — the frontpage: who and where you are, search, and every place, each tile leading to its page here. */
function Front({ modules, onPick }: { modules: AvailableModule[]; onPick: (index: number) => void }) {
  const colors = useThemeColors();
  return (
    <ScrollView contentContainerClassName="gap-6 px-4 pb-10 pt-4" showsVerticalScrollIndicator={false}>
      <Guard.Lok>
        <Greeting />
      </Guard.Lok>
      <SearchPill large />
      <View className="gap-2">
        <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Modules</Text>
        <View className="-mx-1 flex-row flex-wrap">
          {modules.map((module, index) => (
            <Animated.View key={module.key} entering={enterRise(index)} className="w-1/4 p-1">
              <PressableScale
                haptic
                onPress={() => onPick(index + 1)}
                accessibilityRole="button"
                accessibilityLabel={module.label}
                className={`items-center gap-2 rounded-2xl py-3 ${module.status === 'invalid' ? 'opacity-35' : ''}`}
              >
                <View className="h-14 w-14 items-center justify-center rounded-2xl border border-border/40 bg-primary/10">
                  <NamedIcon name={module.icon} size={24} color={colors.primary} />
                </View>
                <Text numberOfLines={1} className="text-xs text-foreground">
                  {module.label}
                </Text>
              </PressableScale>
            </Animated.View>
          ))}
        </View>
        <Text className="px-1 text-xs text-muted-foreground">Swipe sideways to go through what is going on in each place.</Text>
      </View>
    </ScrollView>
  );
}

/** One module's page of the pager: its name, the way into it, and what is going on in it. */
function ModulePage({ module }: { module: AvailableModule }) {
  const colors = useThemeColors();
  return (
    <ScrollView contentContainerClassName="gap-6 pb-10 pt-4" showsVerticalScrollIndicator={false}>
      <View className="flex-row items-center gap-3 px-4">
        <View className="h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
          <NamedIcon name={module.icon} size={20} color={colors.primary} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-2xl font-semibold tracking-tight text-foreground">{module.label}</Text>
          {module.description ? (
            <Text numberOfLines={2} className="text-sm text-muted-foreground">
              {module.description}
            </Text>
          ) : null}
        </View>
      </View>
      <ModuleView moduleKey={module.key} />
      <PressableScale
        onPress={() => switchPlace(homeOf(module))}
        className="mx-4 flex-row items-center justify-center gap-1.5 rounded-2xl border border-primary/35 bg-primary/10 py-3.5"
      >
        <Text className="font-semibold text-primary">Open {module.label}</Text>
        <ChevronRight size={16} color={colors.primary} />
      </PressableScale>
    </ScrollView>
  );
}

type Slot = { x: number; width: number };

/**
 * Home: the frontpage, then one page for every module this organization
 * has, side by side — swipe between them. The chips name them, with a
 * highlight that follows the finger; the dock names the one on show, and
 * Home comes back to it after a trip elsewhere. A page is only drawn once it
 * is next to the one on show, so Home does not ask every server at once.
 */
export function ModulePager() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const available = useAvailableModules();
  const modules = React.useMemo(() => available.filter((m) => m.key !== 'home'), [available]);
  const keys = React.useMemo(() => [null, ...modules.map((m) => m.key)], [modules]);
  const setShownKey = useDockStore((state) => state.setShownKey);
  const colors = useThemeColors();
  const [sorting, setSorting] = React.useState(false);

  // Back on Home, it opens on the module it was left on.
  const [startKey] = React.useState(() => useDockStore.getState().shownKey);
  const start = Math.max(0, keys.indexOf(startKey));
  const [index, setIndex] = React.useState(start);
  const [seen, setSeen] = React.useState(() => new Set([start - 1, start, start + 1]));

  const pager = useAnimatedRef<Animated.ScrollView>();
  const strip = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(start * width);
  const slots = useSharedValue<(Slot | null)[]>([]);
  const count = keys.length;

  const settle = React.useCallback(
    (next: number) => {
      setIndex((was) => {
        if (was !== next) selectHaptic();
        return next;
      });
      setSeen((prev) => (prev.has(next - 1) && prev.has(next + 1) ? prev : new Set([...prev, next - 1, next, next + 1])));
      setShownKey(keys[next] ?? null);
    },
    [keys, setShownKey],
  );

  React.useEffect(() => setShownKey(keys[start] ?? null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = useAnimatedScrollHandler({ onScroll: (event) => x.set(event.contentOffset.x) });

  // Keep the chip on show in view, as the pages move.
  useAnimatedReaction(
    () => Math.round(x.value / width),
    (page, previous) => {
      if (page === previous) return;
      const slot = slots.value[page];
      if (slot) scrollTo(strip, Math.max(0, slot.x - 24), 0, true);
    },
  );

  const highlight = useAnimatedStyle(() => {
    // Only once every chip is measured: their layouts come one by one, in no promised order.
    const all = slots.value.slice(0, count);
    if (count < 2 || all.length < count) return { opacity: 0 };
    const measured: Slot[] = [];
    for (const slot of all) {
      if (!slot) return { opacity: 0 };
      measured.push(slot);
    }
    const pages = measured.map((_, i) => i * width);
    return {
      opacity: 1,
      left: interpolate(x.value, pages, measured.map((s) => s.x), 'clamp'),
      width: interpolate(x.value, pages, measured.map((s) => s.width), 'clamp'),
    };
  });

  const goTo = (page: number) => {
    pager.current?.scrollTo({ x: page * width, animated: true });
    settle(page);
  };

  const measure = (i: number) => (event: LayoutChangeEvent) => {
    const { x: left, width: w } = event.nativeEvent.layout;
    slots.modify((all) => {
      'worklet';
      const next: (Slot | null)[] = [];
      for (let j = 0; j < Math.max(all.length, i + 1); j++) next.push(all[j] ?? null);
      next[i] = { x: left, width: w };
      return next;
    });
  };

  return (
    <View className="flex-1 bg-background">
      <Aurora style={{ bottom: undefined, height: 320 }} />
      <View style={{ paddingTop: insets.top + 6 }} className="flex-row items-center">
        <Animated.ScrollView
          ref={strip}
          horizontal
          showsHorizontalScrollIndicator={false}
          className="flex-1"
          contentContainerClassName="px-3 py-1.5"
        >
          <View className="flex-row gap-1">
            <Animated.View
              pointerEvents="none"
              style={highlight}
              className="absolute bottom-0 top-0 rounded-full border border-primary/35 bg-primary/15"
            />
            {keys.map((key, i) => {
              const module = modules[i - 1];
              return (
                <Pressable
                  key={key ?? 'home'}
                  onLayout={measure(i)}
                  onPress={() => goTo(i)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i === index }}
                  className="h-9 flex-row items-center gap-1.5 rounded-full px-3.5"
                >
                  <Text className={`text-sm ${i === index ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                    {module ? module.label : 'Home'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.ScrollView>
        <Pressable
          onPress={() => setSorting(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Sort modules"
          className="mr-2 h-9 w-9 items-center justify-center rounded-full active:bg-muted"
        >
          <Menu size={20} color={colors.foreground} />
        </Pressable>
      </View>
      <ReorderModules visible={sorting} modules={modules} onClose={() => setSorting(false)} />

      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        // iOS starts there; Android only takes `contentOffset` as a hint, so it is moved there once laid out.
        contentOffset={{ x: start * width, y: 0 }}
        onLayout={() => {
          if (start > 0) pager.current?.scrollTo({ x: start * width, animated: false });
        }}
        onMomentumScrollEnd={(event) => settle(Math.round(event.nativeEvent.contentOffset.x / width))}
        className="flex-1"
      >
        <View style={{ width }}>
          <Front modules={modules} onPick={goTo} />
        </View>
        {modules.map((module, i) => (
          <View key={module.key} style={{ width }}>
            {seen.has(i + 1) ? <ModulePage module={module} /> : null}
          </View>
        ))}
      </Animated.ScrollView>
    </View>
  );
}
