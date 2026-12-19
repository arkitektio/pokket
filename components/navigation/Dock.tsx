import { Text } from '@/components/ui/text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { DOCK_HEIGHT, DOCK_MARGIN, useDockShown, useDockStore } from '@/lib/dock';
import { MODULE_CATALOG, moduleByKey, moduleForPath } from '@/lib/modules/catalog';
import { NamedIcon } from '@/lib/modules/registry';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, usePathname } from 'expo-router';
import { Bell, ChevronsUpDown, Search } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion, SlideInDown, SlideOutDown } from 'react-native-reanimated';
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

/**
 * The bottom of every page — direction B of the redesign: search, the place
 * you are in, and what can be done about the page. Not tabs: the place opens
 * the search panel on its places, and picking one starts its history over,
 * as the sidebar did. Search grows out of the dock (`app/search.tsx`), so the
 * dock tells it where it stands.
 */
export function Dock() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const shown = useDockShown();
  const place = usePlace();
  const setRect = useDockStore((state) => state.setRect);
  const ref = React.useRef<ViewInstance>(null);

  const measure = React.useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width && height) setRect({ x, y, width, height });
    });
  }, [setRect]);

  if (!shown) return null;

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
        <PressableScale
          haptic
          onPress={() => {
            measure();
            router.push('/search');
          }}
          accessibilityRole="search"
          accessibilityLabel="Search"
          className="h-12 w-12 items-center justify-center rounded-2xl"
        >
          <Search size={21} color={colors.foreground} />
        </PressableScale>

        <PressableScale
          haptic
          scaleTo={0.97}
          onPress={() => {
            measure();
            router.push('/search?places=1');
          }}
          accessibilityRole="button"
          accessibilityLabel={`${place.label}. Go somewhere else`}
          className="h-12 flex-1 flex-row items-center justify-center gap-2 overflow-hidden rounded-2xl border border-primary/35 bg-primary/10"
        >
          <Animated.View
            key={place.label}
            entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
            exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
            className="flex-row items-center gap-2"
          >
            <NamedIcon name={place.icon} size={17} color={colors.primary} />
            <Text numberOfLines={1} className="text-[15px] font-semibold text-foreground">
              {place.label}
            </Text>
            {place.sub ? <Text className="text-xs text-muted-foreground">{place.sub}</Text> : null}
          </Animated.View>
          <ChevronsUpDown size={14} color={colors.mutedForeground} />
        </PressableScale>

        <MoreButton
          variant="dock"
          empty={
            <Pressable
              onPress={() => showPage('/notifications')}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              className="h-12 w-12 items-center justify-center rounded-2xl active:bg-muted"
            >
              <Bell size={20} color={colors.foreground} />
            </Pressable>
          }
        />
      </View>
    </Animated.View>
  );
}
