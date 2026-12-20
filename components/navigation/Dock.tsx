import { Text } from '@/components/ui/text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { DOCK_HEIGHT, DOCK_MARGIN, useDockShown, useDockStore } from '@/lib/dock';
import { MODULE_CATALOG, moduleByKey, moduleForPath } from '@/lib/modules/catalog';
import { NamedIcon } from '@/lib/modules/registry';
import { showPage, switchPlace } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, usePathname } from 'expo-router';
import { Bell, ChevronLeft, Search } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, View, type ViewInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, SlideInDown, SlideOutDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

/** Back: one step in the page's history, or Home from a place's own page (places start their history over). */
const goBack = () => {
  if (router.canGoBack()) router.back();
  else switchPlace('/');
};

/**
 * The bottom of every page, direction B of the redesign: Back at the left,
 * search in the middle, and at the right what the page on show is for (its
 * `useDockAction`: Assign on an action), else its "…", else notifications.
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
  const home = pathname === '/';

  const measure = React.useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width && height) setRect({ x, y, width, height });
    });
  }, [setRect]);

  if (!shown) return null;

  const bell = (
    <Pressable
      onPress={() => showPage('/notifications')}
      accessibilityRole="button"
      accessibilityLabel="Notifications"
      className="h-12 w-12 items-center justify-center rounded-2xl active:bg-muted"
    >
      <Bell size={20} color={colors.foreground} />
    </Pressable>
  );

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(22).stiffness(260).reduceMotion(ReduceMotion.System)}
      exiting={SlideOutDown.duration(160).reduceMotion(ReduceMotion.System)}
      style={{ paddingBottom: insets.bottom + DOCK_MARGIN, paddingTop: DOCK_MARGIN }}
      className="bg-background px-3"
    >
      <View
        ref={ref}
        onLayout={measure}
        style={{ height: DOCK_HEIGHT, elevation: 8 }}
        className="flex-row items-center gap-1.5 rounded-[22px] border border-border bg-card p-1.5 shadow-lg shadow-black/60"
      >
        {home ? (
          bell
        ) : (
          <PressableScale
            haptic
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            className="h-12 w-12 items-center justify-center rounded-2xl"
          >
            <ChevronLeft size={24} color={colors.foreground} />
          </PressableScale>
        )}

        <PressableScale
          haptic
          scaleTo={0.97}
          onPress={() => {
            measure();
            router.push('/search');
          }}
          onLongPress={() => {
            measure();
            router.push('/search?places=1');
          }}
          accessibilityRole="search"
          accessibilityLabel={`Search. In ${place.label}; hold to go somewhere else`}
          className="h-12 min-w-0 flex-1 flex-row items-center gap-2 overflow-hidden rounded-2xl border border-primary/35 bg-primary/10 px-3.5"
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
            entering={ZoomIn.springify().damping(18).stiffness(260).reduceMotion(ReduceMotion.System)}
            exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
          >
            <PressableScale
              haptic
              onPress={action.run}
              disabled={action.disabled || action.busy}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              style={{ opacity: action.disabled ? 0.45 : 1 }}
              className="h-12 max-w-[150px] flex-row items-center justify-center gap-2 rounded-2xl bg-primary px-4"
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
          <MoreButton variant="dock" empty={home ? <View className="w-12" /> : bell} />
        )}
      </View>
    </Animated.View>
  );
}
