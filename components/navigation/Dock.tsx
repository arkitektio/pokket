import { Text } from '@/components/ui/text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { DOCK_HEIGHT, DOCK_MARGIN, type DockFilter, filterActive, goToModule, useDockShown, useDockStore } from '@/lib/dock';
import { useAvailableModules } from '@/lib/modules/useAvailableModules';
import { MODULE_CATALOG, moduleByKey, moduleForPath } from '@/lib/modules/catalog';
import { NamedIcon } from '@/lib/modules/registry';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, usePathname } from 'expo-router';
import { Bell, ChevronLeft, Search, UserRound } from 'lucide-react-native';
import { OrgSwitcherSheet } from '@/components/profile/OrgSwitcherSheet';
import { ProfileAvatar } from '@/components/profile/ProfileAvatar';
import { App } from '@/lib/app/App';
import { profileTitle } from '@/lib/arkitekt/fakts/profileStorageSchema';
import * as React from 'react';
import { ActivityIndicator, BackHandler, Pressable, View, type ViewInstance } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type WithSpringConfig,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrangeDock } from '@/components/actions/ArrangeDock';
import { DockActions, DockTray, TrayToggle, type DockLink, useDockEntries, useHasPageActions } from '@/components/actions/PageActions';
import { selectHaptic } from '@/lib/motion';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

/** The place on show: the page's module, or on Home the module swiped to. */
function usePlace() {
  const pathname = usePathname();
  const shownKey = useDockStore((state) => state.shownKey);
  if (pathname === '/') {
    const shown = shownKey ? moduleByKey(shownKey) : undefined;
    return shown ? { label: shown.label, icon: shown.icon, sub: null } : { label: 'Home', icon: 'home', sub: null };
  }
  const module = moduleForPath(pathname, MODULE_CATALOG);
  return module ? { label: module.label, icon: module.icon, sub: null } : { label: 'Home', icon: 'home', sub: null };
}

/** You, as the organization you are acting in: opens the switcher. */
function AccountButton() {
  const active = App.useActiveProfile();
  const switching = App.useSwitchingProfileId();
  const colors = useThemeColors();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <PressableScale
        haptic
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={active ? `${profileTitle(active)}. Switch organization` : 'Switch organization'}
        className="h-12 w-12 items-center justify-center rounded-full"
      >
        {switching ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : active ? (
          <ProfileAvatar profile={active} size={34} />
        ) : (
          <UserRound size={20} color={colors.foreground} />
        )}
      </PressableScale>
      <OrgSwitcherSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * Back: one step in the page's history; with none left (a place's own page,
 * a module's page of Home), Home's first page, the last stop.
 */
const goBack = () => {
  if (router.canGoBack()) router.back();
  else goToModule(null);
};

const NO_FILTERS: DockFilter[] = [];

/** The tray's spring: settles quickly, keeps a swipe's speed, barely overshoots. */
const TRAY_SPRING: WithSpringConfig = { damping: 26, stiffness: 300, mass: 0.8, reduceMotion: ReduceMotion.System };
/** How fast a flick must be to decide the tray on its own (points a second). */
const FLICK = 500;

/** The other pages of the place on show, for the tray: what you would otherwise go back to Home for. */
function usePlaceLinks(pathname: string): DockLink[] {
  const modules = useAvailableModules();
  const shownKey = useDockStore((state) => state.shownKey);
  return React.useMemo(() => {
    const key = pathname === '/' ? shownKey : moduleForPath(pathname, MODULE_CATALOG)?.key;
    const module = key ? modules.find((candidate) => candidate.key === key) : undefined;
    if (!module) return [];
    return module.navLinks
      .filter((link) => !link.home && link.route !== pathname)
      .map((link) => ({ key: link.route, label: link.label, icon: link.icon ?? module.icon, route: link.route }));
  }, [modules, pathname, shownKey]);
}

/**
 * The bottom of every page, direction B of the redesign, floating over the
 * page as in a photo app (pages end with `DockSpacer` to scroll clear of it).
 * It is part of the app's frame, so it stays while pages change under it and
 * only its contents move: Back at the left, search in the middle, and at the
 * right what the page on show is for (its `useDockAction`), else the round
 * button of the tray. Home's first page has notifications where Back would be,
 * and your account at the right. A page with things to do (a detail page) has
 * its actions in a word each instead of the wide search.
 *
 * A swipe up on the dock, on any page, opens the tray above the row: search
 * (hold it for the places), what the row has no room for, and the other pages
 * of the place. The tray follows the finger: one value (`progress`, 0 shut to
 * 1 open) drives its height, the shade behind it and the turn of the chevron,
 * and a spring takes it the rest of the way, carrying the swipe's speed.
 * Search grows out of the dock (`app/search.tsx`), so the dock tells it where
 * it stands.
 */
export function Dock() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const shown = useDockShown();
  const pathname = usePathname();
  const place = usePlace();
  const action = useDockStore((state) => state.action);
  const filters = useDockStore((state) => state.filters?.list) ?? NO_FILTERS;
  const filtered = filters.filter(filterActive).length;
  const setRect = useDockStore((state) => state.setRect);
  const ref = React.useRef<ViewInstance>(null);
  const shownKey = useDockStore((state) => state.shownKey);
  // Home's first page has nothing behind it; a module's page of Home has that first page.
  const home = pathname === '/' && shownKey === null;
  // A page with things to do (a detail page) lays them out instead of the wide search.
  const actionsHere = useHasPageActions(pathname);
  // Kept for the page it was opened on: going elsewhere closes it.
  const [openOn, setOpenOn] = React.useState<string | null>(null);
  const open = shown && openOn === pathname;
  const setOpen = React.useCallback(
    (next: boolean | ((was: boolean) => boolean)) =>
      setOpenOn((was) => ((typeof next === 'function' ? next(was === pathname) : next) ? pathname : null)),
    [pathname],
  );
  // Elsewhere the row has search and the page's one action; the tray takes everything else.
  const { row, tray, mounts, kind, arranged, rowCount } = useDockEntries(pathname, actionsHere ? action : null, shown, actionsHere);
  const [arranging, setArranging] = React.useState(false);
  const links = usePlaceLinks(pathname);

  const progress = useSharedValue(0);
  const trayHeight = useSharedValue(0);
  const start = useSharedValue(0);
  // Where a swipe left the tray: it is already springing there, with the swipe's speed, so the state catching up must not restart it.
  const swiped = useSharedValue(-1);
  React.useEffect(() => {
    const was = swiped.get();
    swiped.set(-1);
    if (was === (open ? 1 : 0)) return;
    progress.set(withSpring(open ? 1 : 0, TRAY_SPRING));
  }, [open, progress, swiped]);

  // Always mounted, so the tray and the swipe outlive a keyboard: hidden, the dock slides below the screen.
  const away = useSharedValue(shown ? 0 : 1);
  React.useEffect(() => {
    away.set(withSpring(shown ? 0 : 1, { damping: 24, stiffness: 260, reduceMotion: ReduceMotion.System }));
  }, [shown, away]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: away.get() * 140 }] }));

  React.useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open, setOpen]);

  const settle = React.useCallback(
    (next: boolean) => {
      if (next === open) return;
      swiped.set(next ? 1 : 0);
      selectHaptic();
      setOpen(next);
    },
    [open, setOpen, swiped],
  );

  // Runs on the UI thread: the tray is where the finger is, frame by frame.
  const swipe = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(shown)
        // Shut, only a clear swipe up takes over (a tap that drifts stays a tap); open, down closes it too.
        .activeOffsetY(open ? [-16, 16] : -16)
        .failOffsetX([-20, 20])
        .onBegin(() => {
          start.set(progress.get());
        })
        .onUpdate(({ translationY }) => {
          const travel = Math.max(trayHeight.get(), 120);
          progress.set(Math.min(1, Math.max(0, start.get() - translationY / travel)));
        })
        .onEnd(({ velocityY }) => {
          const now = progress.get();
          const next = velocityY < -FLICK ? true : velocityY > FLICK ? false : now > 0.5;
          progress.set(withSpring(next ? 1 : 0, { ...TRAY_SPRING, velocity: -velocityY / Math.max(trayHeight.get(), 120) }));
          runOnJS(settle)(next);
        }),
    [shown, open, progress, start, trayHeight, settle],
  );

  const trayStyle = useAnimatedStyle(() => ({
    height: progress.get() * trayHeight.get(),
    opacity: interpolate(progress.get(), [0, 0.5], [0, 1], Extrapolation.CLAMP),
  }));
  const trayInner = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(progress.get(), [0, 1], [16, 0], Extrapolation.CLAMP) }],
  }));
  const shade = useAnimatedStyle(() => ({ opacity: progress.get() }));

  // What stands after Back; a new kind of row fades in, on the UI thread, when the page changes it.
  const mode = actionsHere ? 'actions' : home ? 'home' : action ? 'action' : 'search';
  const rowFade = useSharedValue(1);
  React.useEffect(() => {
    rowFade.set(0);
    rowFade.set(withTiming(1, { duration: 200, reduceMotion: ReduceMotion.System }));
  }, [mode, rowFade]);
  const rowStyle = useAnimatedStyle(() => ({ opacity: rowFade.get() }));

  const measure = React.useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width && height) setRect({ x, y, width, height });
    });
  }, [setRect]);

  const search = () => {
    measure();
    router.push('/search');
  };
  const places = () => {
    measure();
    router.push('/search?places=1');
  };
  const toggle = () => setOpen((was) => !was);

  const bottom = insets.bottom + DOCK_MARGIN;
  return (
    <>
      {mounts}
      <ArrangeDock
        visible={arranging}
        kind={kind}
        entries={arranged}
        rowCount={actionsHere ? rowCount : 0}
        withBar={actionsHere}
        onClose={() => setArranging(false)}
      />
      <Animated.View pointerEvents={open ? 'auto' : 'none'} style={shade} className="absolute inset-0 bg-black/40">
        <Pressable className="flex-1" onPress={() => setOpen(false)} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        pointerEvents={shown ? 'box-none' : 'none'}
        style={[{ paddingBottom: bottom }, slide]}
        className="absolute bottom-0 left-0 right-0 px-3"
      >
        <GestureDetector gesture={swipe}>
          <View style={{ elevation: 10 }} className="rounded-[30px] border border-border bg-card p-1.5 shadow-xl shadow-black/60">
            {/* Laid out whole, revealed from the bottom up as the dock opens. */}
            <Animated.View style={trayStyle} className="overflow-hidden">
              <Animated.View
                style={trayInner}
                className="absolute bottom-0 left-0 right-0"
                onLayout={(event) => {
                  const height = event.nativeEvent.layout.height;
                  trayHeight.set(trayHeight.get() === 0 ? height : withTiming(height, { duration: 200 }));
                }}
              >
                <DockTray
                  entries={tray}
                  filters={filters}
                  links={links}
                  onSearch={search}
                  onPlaces={places}
                  onClose={() => setOpen(false)}
                  onArrange={arranged.length > 1 ? () => setArranging(true) : undefined}
                />
              </Animated.View>
            </Animated.View>
            <View ref={ref} onLayout={measure} style={{ height: DOCK_HEIGHT - 14 }} className="flex-row items-center gap-1.5">
              <View>
                {home ? (
                  <Pressable
                    onPress={() => showPage('/notifications')}
                    accessibilityRole="button"
                    accessibilityLabel="Notifications"
                    className="h-12 w-12 items-center justify-center rounded-full active:bg-muted"
                  >
                    <Bell size={20} color={colors.foreground} />
                  </Pressable>
                ) : (
                  <PressableScale
                    haptic
                    onPress={goBack}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    className="h-12 w-12 items-center justify-center rounded-full"
                  >
                    <ChevronLeft size={24} color={colors.foreground} />
                  </PressableScale>
                )}
              </View>

              <Animated.View style={rowStyle} className="min-w-0 flex-1 flex-row items-center gap-1.5">
                {actionsHere ? (
                  <DockActions row={row} progress={progress} filtered={filtered} onToggle={toggle} onArrange={() => setArranging(true)} />
                ) : (
                  <>
                    <PressableScale
                      haptic
                      scaleTo={0.97}
                      onPress={search}
                      onLongPress={places}
                      accessibilityRole="search"
                      accessibilityLabel={`Search. In ${place.label}; hold to go somewhere else`}
                      className="h-12 min-w-0 flex-1 flex-row items-center gap-2 overflow-hidden rounded-full border border-primary/35 bg-primary/10 px-4"
                    >
                      <Search size={18} color={colors.foreground} />
                      <Text numberOfLines={1} className="text-[15px] text-muted-foreground">
                        Search
                      </Text>
                      <View className="flex-1" />
                      <View className="min-w-0 shrink flex-row items-center gap-1.5">
                        <NamedIcon name={place.icon} size={14} color={colors.primary} />
                        <Text numberOfLines={1} className="shrink text-xs font-semibold text-foreground">
                          {place.label}
                        </Text>
                      </View>
                    </PressableScale>

                    {action && filters.length ? <TrayToggle progress={progress} onToggle={toggle} filtered={filtered} /> : null}
                    {action ? (
                      <PressableScale
                        haptic
                        scaleTo={0.97}
                        onPress={action.run}
                        disabled={action.disabled || action.busy}
                        accessibilityRole="button"
                        accessibilityLabel={action.label}
                        style={{ opacity: action.disabled ? 0.45 : 1 }}
                        className={`h-12 max-w-[150px] flex-row items-center justify-center gap-2 rounded-full px-5 ${
                          action.destructive ? 'border border-destructive/40 bg-destructive/10' : 'bg-primary'
                        }`}
                      >
                        {action.busy ? (
                          <ActivityIndicator size="small" color={action.destructive ? colors.destructive : colors.primaryForeground} />
                        ) : action.icon ? (
                          React.createElement(action.icon, { size: 16, color: action.destructive ? colors.destructive : colors.primaryForeground })
                        ) : null}
                        <Text numberOfLines={1} className={`text-[15px] font-semibold ${action.destructive ? 'text-destructive' : 'text-primary-foreground'}`}>
                          {action.label}
                        </Text>
                      </PressableScale>
                    ) : home ? (
                      // Home's first page: who you are, and the other organizations.
                      <AccountButton />
                    ) : (
                      <TrayToggle progress={progress} onToggle={toggle} filtered={filtered} />
                    )}
                  </>
                )}
              </Animated.View>
            </View>
          </View>
        </GestureDetector>
      </Animated.View>
    </>
  );
}
