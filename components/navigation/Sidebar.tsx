import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { useArkitektActions } from '@/lib/arkitekt/hooks';
import { isRouteActive, linkParams, MODULE_CATALOG, moduleForPath, type NavLinkDecl } from '@/lib/modules/catalog';
import { layoutModuleNav } from '@/lib/modules/layout';
import { NamedIcon } from '@/lib/modules/registry';
import { type AvailableModule, useAvailableModules } from '@/lib/modules/useAvailableModules';
import { switchPlace } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { type DrawerContentComponentProps, useDrawerStatus } from 'expo-router/drawer';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet } from './ActionSheet';
import { ServiceInfo } from './ModuleGrid';
import { SearchPill } from './SearchPill';
import { SidebarFooter } from './SidebarFooter';

type Params = Record<string, string | string[] | undefined>;

const homeOf = (module: AvailableModule) => module.navLinks.find((link) => link.home)?.route ?? module.route;

/** A page of a module, indented under it; the one on show is marked. */
function LinkRow({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityState={{ selected: on }}
      className={`ml-9 flex-row items-center rounded-lg px-3 py-2 active:bg-muted ${on ? 'bg-primary/10' : ''}`}
    >
      <Text numberOfLines={1} className={`flex-1 text-sm ${on ? 'font-semibold text-primary' : 'text-foreground'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A module's pages, its home first as "Overview", then its groups. */
function ModulePages({
  module,
  pathname,
  params,
  onNavigate,
}: {
  module: AvailableModule;
  pathname: string;
  params: Params;
  onNavigate: (route: string) => void;
}) {
  const { groups } = React.useMemo(() => layoutModuleNav(module), [module]);
  const siblings = React.useMemo(() => linkParams(module), [module]);
  const active = (route: string) => isRouteActive(route, pathname, params, siblings);
  const home = homeOf(module);
  return (
    <View className="pb-2">
      {module.status === 'invalid' ? (
        <Text className="ml-12 py-1 text-xs text-destructive">Not connected — long-press for details.</Text>
      ) : null}
      <LinkRow label="Overview" on={active(home)} onPress={() => onNavigate(home)} />
      {groups.map((group) => (
        <View key={group.title}>
          {groups.length > 1 ? (
            <Text className="ml-12 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.title}
            </Text>
          ) : null}
          {group.links.map((link: NavLinkDecl) => (
            <LinkRow key={link.route} label={link.label} on={active(link.route)} onPress={() => onNavigate(link.route)} />
          ))}
        </View>
      ))}
    </View>
  );
}

const hasPages = (module: AvailableModule) => module.navLinks.some((link) => !link.home);

/**
 * The sidebar: one list. Search on top, then every module with its pages
 * under it — the one on show open, the others a tap away — and the
 * organization at the foot. Picking a page is a place switch: history starts
 * over there. A long press on a module says how its service is doing.
 */
export function Sidebar({ navigation }: DrawerContentComponentProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const modules = useAvailableModules();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const status = useDrawerStatus();
  const deployment = App.useActiveProfile()?.label.endpointName;
  const { retryService } = useArkitektActions();
  const [info, setInfo] = React.useState<AvailableModule | null>(null);

  const currentKey = moduleForPath(pathname, MODULE_CATALOG)?.key;
  // Each time it opens, only the module on show is open; taps open others
  // until it closes.
  const [opened, setOpened] = React.useState<Set<string> | null>(null);
  const [lastStatus, setLastStatus] = React.useState(status);
  if (status !== lastStatus) {
    setLastStatus(status);
    if (status === 'open') setOpened(null);
  }
  const isOpen = (key: string) => (opened ? opened.has(key) : key === currentKey);
  const toggle = (key: string) => {
    const next = new Set(opened ?? (currentKey ? [currentKey] : []));
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpened(next);
  };

  const close = () => navigation.closeDrawer();
  // Navigate first: the page starts mounting while the drawer slides shut.
  const go = (route: string) => {
    switchPlace(route);
    close();
  };

  return (
    <View style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }} className="flex-1 bg-card px-3">
      <View className="flex-row items-baseline gap-2 px-1 pb-3">
        <Text className="text-lg font-bold text-card-foreground">Orkestrator</Text>
        <Text className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">pokket edition</Text>
        {deployment ? (
          <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
            {deployment}
          </Text>
        ) : null}
      </View>

      <SearchPill onOpen={close} />

      <ScrollView className="mt-3 flex-1" contentContainerClassName="pb-4" showsVerticalScrollIndicator={false}>
        {modules.map((module) => {
          const pages = hasPages(module);
          const expanded = pages && isOpen(module.key);
          const here = module.key === currentKey;
          const dim = module.status === 'invalid' ? 'opacity-40' : module.status === 'checking' ? 'opacity-70' : '';
          const Chevron = expanded ? ChevronDown : ChevronRight;
          return (
            <View key={module.key}>
              <Pressable
                onPress={() => (pages ? toggle(module.key) : go(homeOf(module)))}
                onLongPress={() => (module.serviceKey ? setInfo(module) : undefined)}
                accessibilityRole="button"
                accessibilityLabel={module.label}
                accessibilityState={pages ? { expanded } : undefined}
                className={`flex-row items-center gap-3 rounded-xl px-2 py-2.5 active:bg-muted ${dim}`}
              >
                <View className={`h-8 w-8 items-center justify-center rounded-lg ${here ? 'bg-primary/15' : 'bg-muted'}`}>
                  <NamedIcon name={module.icon} size={16} color={here ? colors.primary : colors.foreground} />
                </View>
                <Text className={`flex-1 text-base ${here ? 'font-semibold text-foreground' : 'text-foreground'}`}>
                  {module.label}
                </Text>
                {pages ? <Chevron size={16} color={colors.mutedForeground} /> : null}
              </Pressable>
              {expanded ? <ModulePages module={module} pathname={pathname} params={params} onNavigate={go} /> : null}
            </View>
          );
        })}
      </ScrollView>

      <SidebarFooter onSettings={() => go('/settings')} />

      <ActionSheet
        visible={!!info}
        title={info?.label}
        onClose={() => setInfo(null)}
        options={info?.serviceKey ? [{ label: 'Retry connection', onPress: () => void retryService(info.serviceKey!) }] : []}
      >
        {info?.serviceKey ? <ServiceInfo serviceKey={info.serviceKey} /> : null}
      </ActionSheet>
    </View>
  );
}
