import { Text } from '@/components/ui/text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { DOCK_HEIGHT, DOCK_MARGIN, goToModule, useDockShown, useDockStore } from '@/lib/dock';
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
import Animated, { FadeIn, FadeOut, ReduceMotion, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DockActions, DockTray, useDockEntries, useHasPageActions } from '@/components/actions/PageActions';
import { layoutSpring } from '@/lib/motion';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { MoreButton } from './MoreButton';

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

/**
 * The bottom of every page, direction B of the redesign: Back at the left,
 * search in the middle, and at the right what the page on show is for (its
 * `useDockAction`: Assign on an action, a module's own on its page of Home),
 * else its "…". Home's first page, the last stop, has notifications where
 * Back would be, and your account at the right.
 * A page with things to do (a detail page) has, after Back, a small search
 * and then its actions in a word each instead (`DockActions`).
 * Search names the place you are in and lists the places when nothing is
 * typed; it grows out of the dock (`app/search.tsx`), so the dock tells it
 * where it stands. Hold it to go straight to the places.
 */
export function Dock() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const shown = useDockShown();
  const pathname = usePathname();
  const place = usePlace();
  const action = useDockStore((state) => state.action);
  const setRect = useDockStore((state) => state.setRect);
  const ref = React.useRef<ViewInstance>(null);
  const shownKey = useDockStore((state) => state.shownKey);
  // Home's first page has nothing behind it; a module's page of Home has that first page.
  const home = pathname === '/' && shownKey === null;
  // A page with things to do (a detail page) lays them out instead of the wide search.
  const actionsHere = useHasPageActions(pathname);
  // A swipe up on the dock (or its round button) opens the tray: search, and what the row has no room for.
  const trayHere = shown && actionsHere;
  // Kept for the page it was opened on: going elsewhere closes it.
  const [openOn, setOpenOn] = React.useState<string | null>(null);
  const open = trayHere && openOn === pathname;
  const setOpen = React.useCallback(
    (next: boolean | ((was: boolean) => boolean)) =>
      setOpenOn((was) => ((typeof next === 'function' ? next(was === pathname) : next) ? pathname : null)),
    [pathname],
  );
  const { row, tray, mounts } = useDockEntries(pathname, action, trayHere);
  React.useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open, setOpen]);

  const swipe = React.useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(trayHere)
        .activeOffsetY([-12, 12])
        .failOffsetX([-24, 24])
        .onEnd(({ translationY, velocityY }) => {
          if (translationY < -24 || velocityY < -400) setOpen(true);
          else if (translationY > 24 || velocityY > 400) setOpen(false);
        }),
    [trayHere, setOpen],
  );

  const measure = React.useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width && height) setRect({ x, y, width, height });
    });
  }, [setRect]);

  if (!shown) return null;

  const search = () => {
    measure();
    router.push('/search');
  };
  const places = () => {
    measure();
    router.push('/search?places=1');
  };

  const bell = (
    <Pressable
      onPress={() => showPage('/notifications')}
      accessibilityRole="button"
      accessibilityLabel="Notifications"
      className="h-12 w-12 items-center justify-center rounded-full active:bg-muted"
    >
      <Bell size={20} color={colors.foreground} />
    </Pressable>
  );

  const bottom = insets.bottom + DOCK_MARGIN;
  return (
    <>
      {mounts}
      {open ? (
        <Animated.View
          entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(140).reduceMotion(ReduceMotion.System)}
          className="absolute inset-0 bg-black/40"
        >
          <Pressable className="flex-1" onPress={() => setOpen(false)} accessibilityLabel="Close" />
        </Animated.View>
      ) : null}
      {/* The dock's place under the page; the dock itself floats over it, to grow upwards without moving the page. */}
      <View style={{ height: DOCK_HEIGHT + DOCK_MARGIN + bottom }} />
      <Animated.View
        entering={SlideInDown.springify().damping(22).stiffness(260).reduceMotion(ReduceMotion.System)}
        exiting={SlideOutDown.duration(160).reduceMotion(ReduceMotion.System)}
        style={{ paddingBottom: bottom, paddingTop: DOCK_MARGIN }}
        className="absolute bottom-0 left-0 right-0 bg-background px-3"
      >
        <GestureDetector gesture={swipe}>
          <Animated.View
            layout={layoutSpring}
            style={{ elevation: 8 }}
            className="rounded-[30px] border border-border bg-card p-1.5 shadow-lg shadow-black/60"
          >
            {open ? (
              <DockTray entries={tray} onSearch={search} onPlaces={places} onClose={() => setOpen(false)} />
            ) : null}
            <View ref={ref} onLayout={measure} style={{ height: DOCK_HEIGHT - 14 }} className="flex-row items-center gap-1.5">
              {home ? (
                bell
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

              {actionsHere ? (
                <DockActions row={row} more={tray.length > 0} open={open} onToggle={() => setOpen((was) => !was)} />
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
                    <Animated.View
                      key={place.label}
                      entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
                      exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
                      className="min-w-0 shrink flex-row items-center gap-1.5"
                    >
                      <NamedIcon name={place.icon} size={14} color={colors.primary} />
                      <Text numberOfLines={1} className="shrink text-xs font-semibold text-foreground">
                        {place.label}
                      </Text>
                    </Animated.View>
                  </PressableScale>

                  {action ? (
                    <Animated.View
                      key={action.owner + action.label}
                      entering={FadeIn.duration(140).reduceMotion(ReduceMotion.System)}
                      exiting={FadeOut.duration(100).reduceMotion(ReduceMotion.System)}
                    >
                      <PressableScale
                        haptic
                        scaleTo={0.97}
                        onPress={action.run}
                        disabled={action.disabled || action.busy}
                        accessibilityRole="button"
                        accessibilityLabel={action.label}
                        style={{ opacity: action.disabled ? 0.45 : 1 }}
                        className="h-12 max-w-[150px] flex-row items-center justify-center gap-2 rounded-full bg-primary px-5"
                      >
                        {action.busy ? (
                          <ActivityIndicator size="small" color={colors.primaryForeground} />
                        ) : action.icon ? (
                          React.createElement(action.icon, { size: 16, color: colors.primaryForeground })
                        ) : null}
                        <Text numberOfLines={1} className="text-[15px] font-semibold text-primary-foreground">
                          {action.label}
                        </Text>
                      </PressableScale>
                    </Animated.View>
                  ) : (
                    // Home's first page: who you are, and the other organizations. Elsewhere the page's "…".
                    home ? <AccountButton /> : <MoreButton variant="dock" empty={<View className="w-12" />} />
                  )}
                </>
              )}
            </View>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </>
  );
}
