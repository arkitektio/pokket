import { DockSpacer } from '@/components/navigation/DockSpacer';
import { hasModuleView, isModuleList, ModuleList, ModuleView } from '@/components/modules/ModuleViews';
import { SearchPill } from '@/components/navigation/SearchPill';
import { Aurora } from '@/components/ui/aurora';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { useDockAction, useDockStore } from '@/lib/dock';
import { MODULE_ACTIONS } from './moduleActions';
import { useMeQuery, useMyOrganizationQuery } from '@/lib/lok/api/graphql';
import { NamedIcon } from '@/lib/modules/registry';
import { type AvailableModule, useAvailableModules } from '@/lib/modules/useAvailableModules';
import { enterRise, selectHaptic } from '@/lib/motion';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useIsFocused } from 'expo-router';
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
const Front = React.memo(function Front({ modules, onPick }: { modules: AvailableModule[]; onPick: (index: number) => void }) {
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
      <DockSpacer />
    </ScrollView>
  );
});

/** Pages shown above a list without an end. */
const FEW = 4;

/**
 * A module's pages, under what is going on in it: the way on, since its page
 * here is its home. Its own first page (All Inboxes, Overview) comes first
 * when it is a list of its own, and always for a module with nothing else to
 * show here (Settings). `few`: above a list without an end only the first
 * ones, the rest a tap away.
 */
function ModulePages({ module, few = false }: { module: AvailableModule; few?: boolean }) {
  const colors = useThemeColors();
  const [all, setAll] = React.useState(!few);
  const home = module.navLinks.find((link) => link.home);
  const lead = home && (home.label !== module.label || !hasModuleView(module.key)) ? home : null;
  const links = [...(lead ? [{ ...lead, label: lead.label === module.label ? `All of ${module.label}` : lead.label }] : []), ...module.navLinks.filter((link) => !link.home)];
  if (!links.length) return null;
  const shown = all ? links : links.slice(0, FEW);
  return (
    <View className="gap-2 px-4">
      {few ? null : <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Pages</Text>}
      <View className="flex-row flex-wrap gap-1.5">
        {shown.map((link) => (
          <PressableScale
            key={link.route}
            haptic
            onPress={() => showPage(link.route)}
            accessibilityRole="link"
            className="h-10 flex-row items-center gap-1.5 rounded-full border border-border/60 bg-card px-3.5"
          >
            <NamedIcon name={link.icon ?? module.icon} size={15} color={colors.primary} />
            <Text className="text-sm text-foreground">{link.label}</Text>
          </PressableScale>
        ))}
        {shown.length < links.length ? (
          <PressableScale
            haptic
            onPress={() => setAll(true)}
            accessibilityRole="button"
            accessibilityLabel="All pages"
            className="h-10 justify-center rounded-full border border-dashed border-border/60 px-3.5"
          >
            <Text className="text-sm text-muted-foreground">{links.length - shown.length} more</Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

/**
 * One module's page of the pager, which is its home: its name, what is going
 * on in it, its pages. Drawn again only when the module changes, not each
 * time Home moves on to another page.
 */
const ModulePage = React.memo(function ModulePage({ module }: { module: AvailableModule }) {
  const colors = useThemeColors();
  const name = (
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
  );
  if (isModuleList(module.key)) {
    return (
      <ModuleList
        moduleKey={module.key}
        header={
          <>
            {name}
            <ModulePages module={module} few />
          </>
        }
      />
    );
  }
  return (
    <ScrollView contentContainerClassName="gap-6 pb-10 pt-4" showsVerticalScrollIndicator={false}>
      {name}
      <ModuleView moduleKey={module.key} />
      <ModulePages module={module} />
      <DockSpacer />
    </ScrollView>
  );
});

type Slot = { x: number; width: number };

/** How many pages to either side of the one on show stay drawn, once seen. */
const KEPT = 2;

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

  // Back on Home, it opens on the module it was left on. Kept by key, not by
  // number: modules come, go and are sorted (Settings) while Home is mounted.
  const [onShow, setOnShow] = React.useState(() => useDockStore.getState().shownKey);
  const index = Math.max(0, keys.indexOf(onShow));
  const [start] = React.useState(index);
  const [seen, setSeen] = React.useState<ReadonlySet<string | null>>(() => new Set([onShow]));

  const pager = useAnimatedRef<Animated.ScrollView>();
  const strip = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(start * width);
  const slots = useSharedValue<(Slot | null)[]>([]);
  const count = keys.length;

  const settle = React.useCallback(
    (next: number) => {
      const key = keys[next] ?? null;
      if (next !== index) selectHaptic();
      setOnShow(key);
      // Its neighbours too, so they stay drawn once swiped away from. Those further off are let go of:
      // each page drawn keeps asking its server, and draws again with every answer.
      setSeen((prev) => {
        const close = keys.slice(Math.max(0, next - KEPT), next + KEPT + 1);
        const kept = close.filter((k, i) => prev.has(k) || Math.abs(Math.max(0, next - KEPT) + i - next) <= 1);
        return kept.length === prev.size && kept.every((k) => prev.has(k)) ? prev : new Set(kept);
      });
      setShownKey(key);
    },
    [keys, index, setShownKey],
  );

  const shownKey = keys[index] ?? null;
  React.useEffect(() => setShownKey(shownKey), [shownKey, setShownKey]);

  // The page on show moved under the scroll (a module turned off, sorted, or
  // arrived; the phone turned): stay on it.
  const stay = React.useCallback(() => pager.current?.scrollTo({ x: index * width, animated: false }), [pager, index, width]);
  const layout = `${width}:${keys.join()}`;
  const laidOut = React.useRef(layout);
  React.useEffect(() => {
    if (laidOut.current === layout) return;
    laidOut.current = layout;
    stay();
  }, [layout, stay]);

  // Back on Home from a page over it: Android may have let go of where it was scrolled to.
  const focused = useIsFocused();
  const stayNow = React.useRef(stay);
  React.useEffect(() => {
    stayNow.current = stay;
  });
  React.useEffect(() => {
    if (focused) stayNow.current();
  }, [focused]);

  // A module asked for while Home is up (search, a crumb): turn to it.
  const turnTo = React.useRef((key: string | null) => void key);
  React.useEffect(() => {
    turnTo.current = (key) => {
      // A module that is not here (turned off, its page opened by a link): Home's first page.
      const page = Math.max(0, keys.indexOf(key));
      pager.current?.scrollTo({ x: page * width, animated: true });
      settle(page);
    };
  });
  React.useEffect(
    () =>
      useDockStore.subscribe((state, before) => {
        if (state.moduleAsked && state.moduleAsked !== before.moduleAsked) turnTo.current(state.moduleAsked.key);
      }),
    [],
  );

  // The module on show puts its own action in the dock; Home's first page has the account there.
  const action = shownKey ? MODULE_ACTIONS[shownKey] : undefined;
  useDockAction(action ? { label: action.label, icon: action.icon, run: () => showPage(action.route) } : null);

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

  // The same function for as long as Home is up, so that Home's first page is not drawn again with every swipe.
  const pick = React.useRef(goTo);
  React.useEffect(() => {
    pick.current = goTo;
  });
  const onPick = React.useCallback((page: number) => pick.current(page), []);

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
      </View>

      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        // iOS starts there; Android only takes `contentOffset` as a hint, so it is moved there once laid out.
        contentOffset={{ x: start * width, y: 0 }}
        // A page more or less is only there to scroll to once it is laid out.
        onContentSizeChange={stay}
        onLayout={stay}
        onMomentumScrollEnd={(event) => settle(Math.round(event.nativeEvent.contentOffset.x / width))}
        className="flex-1"
      >
        <View style={{ width }}>
          <Front modules={modules} onPick={onPick} />
        </View>
        {modules.map((module, i) => (
          <View key={module.key} style={{ width }}>
            {seen.has(module.key) || Math.abs(i + 1 - index) <= 1 ? <ModulePage module={module} /> : null}
          </View>
        ))}
      </Animated.ScrollView>
    </View>
  );
}
