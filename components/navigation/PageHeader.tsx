import { Aurora } from '@/components/ui/aurora';
import { Text } from '@/components/ui/text';
import { MODULE_CATALOG, moduleForPath } from '@/lib/modules/catalog';
import { NamedIcon } from '@/lib/modules/registry';
import { showPage, usePageTitleOf } from '@/lib/navigation';
import { type PageAction, usePageContextOf } from '@/lib/pageContext';
import { goToModule } from '@/lib/dock';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { usePathname } from 'expo-router';
import { type NativeStackHeaderProps } from 'expo-router/native-stack';
import { ChevronRight } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

/**
 * The titles the stack's pages had while on show, by route key: a detail
 * names itself once loaded (`<Stack.Screen options={{ title }}>`), and the
 * crumbs of the pages above it keep that name.
 */
const useTitles = create<{ titles: Record<string, string>; set: (key: string, title: string) => void }>((set) => ({
  titles: {},
  set: (key, title) => set((state) => (state.titles[key] === title ? state : { titles: { ...state.titles, [key]: title } })),
}));

type Crumb = { key: string; label: string; icon?: string; onPress?: () => void };

function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  const colors = useThemeColors();
  const scroll = React.useRef<ScrollViewInstance>(null);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      contentContainerClassName="items-center px-3 py-1.5"
    >
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1;
        return (
          <View key={crumb.key} className="flex-row items-center">
            {index > 0 ? <ChevronRight size={14} color={colors.mutedForeground} /> : null}
            <Pressable
              onPress={crumb.onPress}
              disabled={!crumb.onPress || last}
              accessibilityRole="link"
              className={`h-9 flex-row items-center gap-1.5 rounded-full px-3 ${
                last ? 'border border-primary/35 bg-primary/15' : 'active:bg-muted'
              }`}
            >
              {crumb.icon ? <NamedIcon name={crumb.icon} size={14} color={last ? colors.foreground : colors.mutedForeground} /> : null}
              <Text
                numberOfLines={1}
                className={`max-w-[180px] text-sm ${last ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}
              >
                {crumb.label}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

/**
 * Where the page on show leads (its links: the data, the lineage, what it is
 * part of), under the crumbs: the dock keeps what is done here.
 */
function PageLinks({ links }: { links: PageAction[] }) {
  const colors = useThemeColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5 px-4 pb-2.5">
      {links.map((link) => (
        <Pressable
          key={link.key}
          onPress={() => link.route && showPage(link.route)}
          accessibilityRole="link"
          accessibilityHint={link.description}
          className="h-8 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-3 active:bg-muted"
        >
          {link.icon ? React.createElement(link.icon, { size: 13, color: colors.primary }) : null}
          <Text numberOfLines={1} className="max-w-[180px] text-[13px] text-foreground">
            {link.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/**
 * A page's top, in Home's look: the brand's faint light, and where Home has
 * its modules the way here — Home, the module, then each page of this
 * place's history, the one on show last, by its own name. A crumb goes back
 * to its page; there is no title row and no back arrow of its own. What the
 * page adds (a close, its buttons) sits at the ends of the same row, and
 * where it leads (its links) in a row under it.
 */
export function PageHeader({ navigation, route, options, back }: NativeStackHeaderProps) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const titles = useTitles((state) => state.titles);
  const remember = useTitles((state) => state.set);
  // The page's own name once it has loaded (an agent's, a thread's), else the stack's word for it.
  const own = usePageTitleOf(pathname);
  const title = (navigation.isFocused() ? own : null) || (typeof options.title === 'string' ? options.title : '');

  React.useEffect(() => {
    if (title) remember(route.key, title);
  }, [remember, route.key, title]);

  const state = navigation.getState();
  const index = state.routes.findIndex((r: { key: string }) => r.key === route.key);
  const history = state.routes.slice(0, index + 1);
  const module = moduleForPath(pathname, MODULE_CATALOG);

  const crumbs: Crumb[] = [{ key: 'home', label: 'Home', icon: 'home', onPress: () => goToModule(null) }];
  const firstTitle = titles[history[0]?.key] ?? '';
  if (module && module.key !== 'home' && module.label !== firstTitle) {
    crumbs.push({ key: `module:${module.key}`, label: module.label, icon: module.icon, onPress: () => goToModule(module.key) });
  }
  history.forEach((r: { key: string }, at: number) => {
    const label = at === history.length - 1 ? title : titles[r.key];
    if (!label) return;
    crumbs.push({
      key: r.key,
      label,
      icon: at === 0 && module?.label === label ? module.icon : undefined,
      onPress: () => navigation.pop(history.length - 1 - at),
    });
  });

  const links = (usePageContextOf(pathname)?.actions ?? []).filter((action) => action.route);
  const focused = navigation.isFocused();

  const left = options.headerLeft?.({ canGoBack: !!back, tintColor: undefined });
  const right = options.headerRight?.({ canGoBack: !!back, tintColor: undefined });

  return (
    <View style={{ paddingTop: insets.top + 6 }} className="overflow-hidden bg-background">
      <Aurora id={`aurora-${route.key}`} />
      <View className="flex-row items-center pb-2">
        {left ? <View className="pl-3">{left}</View> : null}
        <View className="min-w-0 flex-1">
          <Crumbs crumbs={crumbs} />
        </View>
        {right ? <View className="flex-row items-center pr-4">{right}</View> : null}
      </View>
      {focused && links.length ? <PageLinks links={links} /> : null}
    </View>
  );
}
