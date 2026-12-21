import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { isDetailPath } from '@/lib/search/scope';
import { type DockAction, type DockFilter, filterActive } from '@/lib/dock';
import { type CallStructure, objectForRoute } from '@/lib/lovekit/call/structures';
import { showPage } from '@/lib/navigation';
import { type PageAction, usePageContextOf } from '@/lib/pageContext';
import { useActionsForQuery } from '@/lib/rekuest/api/graphql';
import { useRunOn } from '@/lib/rekuest/assign/useRunOn';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useMoreItems } from '@/components/navigation/MoreButton';
import { arrange, pageKindOf, useDockArrangement } from '@/lib/dockArrangement';
import type { LucideIcon } from 'lucide-react-native';
import { ArrowUpDown, ChevronDown, ChevronUp, Ellipsis, LayoutDashboard, Link2, MessageCircle, Phone, Play, Search, Zap } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NamedIcon } from '@/lib/modules/registry';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

/** How many of the actions that take the object the tray lists; search finds the rest. */
const REMOTE_SHOWN = 6;
/** How many entries stand in the dock's row; the others are a swipe up away. */
export const ROW_SHOWN = 2;

/** Doing (0), removing (1): the order the dock lays a page's actions out in. */
const actionRank = (action: PageAction) => (action.destructive ? 1 : 0);

const runLocal = (action: PageAction) => (action.route ? showPage(action.route) : action.run?.());

/** A page action's word in the dock: its own `short`, else its label while that is short, else its first word. */
export const shortLabel = (action: Pick<PageAction, 'label' | 'short'>) =>
  action.short ?? (action.label.length <= 12 ? action.label : action.label.split(/\s+/)[0]);

/**
 * What can be done with the page on show: its own actions (`usePageContext`:
 * New, Lineage, All…) and, where rekuest is there, the object the page shows,
 * for the actions that take it.
 */
export function usePageActions(pathname: string) {
  const page = usePageContextOf(pathname);
  const rekuest = App.usePotentialService('rekuest');
  const object = React.useMemo(() => {
    const found = objectForRoute(pathname);
    return rekuest && found && found.identifier !== '@rekuest/action' ? found : null;
  }, [pathname, rekuest]);
  return { page, local: page?.actions ?? [], object };
}

/** Whether the page on show has actions for the dock to lay out instead of its search: every page about one thing does. */
export function useHasPageActions(pathname: string) {
  const { local, object } = usePageActions(pathname);
  return pathname !== '/' && (local.length > 0 || !!object || isDetailPath(pathname));
}

/** One thing to do in the dock: in its row, or in the tray a swipe up opens. */
export type DockEntry = {
  key: string;
  label: string;
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  primary?: boolean;
  destructive?: boolean;
  run: () => void;
};

const MORE_ICONS: Record<string, LucideIcon> = { run: Play, call: Phone, talk: MessageCircle, share: Link2, widget: LayoutDashboard };

/**
 * Everything the dock can do on a page with things to do, in order: the
 * page's main action (in the brand), its others, the first actions that take
 * its object, then its "…" (run any action on it, call, chat, share). The
 * first `ROW_SHOWN` stand in the row (none `withRow` false: a page whose row
 * is search), the rest in the tray, unless you arranged this kind of page
 * (`ArrangeDock`). `mounts` must be
 * rendered for the "…" entries to report themselves.
 */
export function useDockEntries(pathname: string, main: DockAction | null, enabled: boolean, withRow = true) {
  const { local, object } = usePageActions(pathname);
  const [remote, setRemote] = React.useState<DockEntry[]>([]);
  const { mounts, shown } = useMoreItems();

  const mainWord = main?.label ?? null;
  const entries: DockEntry[] = [
    ...(main
      ? [{ key: 'main', label: main.label, icon: main.icon, busy: main.busy, disabled: main.disabled, primary: !main.destructive, destructive: main.destructive, run: main.run }]
      : []),
    // What the page does comes first, then what removes or undoes (in red).
    // Links (a page to go to) are at the top of the page (`PageLinks`), not in the dock.
    ...[...local]
      .filter((action) => !action.route && shortLabel(action) !== mainWord)
      .sort((p, q) => actionRank(p) - actionRank(q))
      .map((action) => ({
        key: `local:${action.key}`,
        label: shortLabel(action),
        icon: action.icon ?? Zap,
        busy: action.busy,
        disabled: action.disabled,
        destructive: action.destructive,
        run: () => runLocal(action),
      })),
    ...(object ? remote : []),
  ];
  const more: DockEntry[] = shown.map((item) => ({
    key: `more:${item.key}`,
    label: item.label,
    icon: MORE_ICONS[item.key] ?? Ellipsis,
    busy: item.busy,
    run: item.run,
  }));
  // As you arranged this kind of page (every thread, every task), else the page's own order.
  const kind = pageKindOf(pathname);
  const arrangement = useDockArrangement((state) => state.byKind[kind]);
  const all = [...entries, ...more];
  const split = arrange(all, arrangement, ROW_SHOWN);
  return {
    kind,
    all,
    arranged: [...split.row, ...split.tray],
    rowCount: split.row.length,
    row: withRow ? split.row : [],
    tray: withRow ? split.tray : [...split.row, ...split.tray],
    mounts: enabled ? (
      <>
        {mounts}
        {object ? <RemoteEntries object={object} report={setRemote} /> : null}
      </>
    ) : null,
  };
}

/** The first actions that take the object on show, reported to the dock (rekuest is there when this is mounted). */
function RemoteEntries({ object, report }: { object: CallStructure; report: (entries: DockEntry[]) => void }) {
  const { data } = useActionsForQuery({
    variables: { identifier: object.identifier },
    fetchPolicy: 'cache-and-network',
  });
  const { pick, assigning } = useRunOn(object);
  const actions = data?.actions;
  React.useEffect(() => {
    report(
      (actions ?? []).slice(0, REMOTE_SHOWN).map((action) => ({
        key: `remote:${action.id}`,
        label: action.name,
        icon: Play,
        busy: assigning,
        run: () => void pick(action),
      })),
    );
  }, [actions, assigning, pick, report]);
  React.useEffect(() => () => report([]), [report]);
  return null;
}

/** A button in the dock: an icon and a word, fully round. `primary` is the page's main action, in the brand. */
function Chip({ entry, grow, onDone, onLongPress }: { entry: DockEntry; grow?: boolean; onDone?: () => void; onLongPress?: () => void }) {
  const colors = useThemeColors();
  const tint = entry.primary ? colors.primaryForeground : entry.destructive ? colors.destructive : colors.primary;
  return (
    <PressableScale
      haptic
      scaleTo={0.97}
      onPress={() => {
        onDone?.();
        entry.run();
      }}
      onLongPress={onLongPress}
      disabled={entry.busy || entry.disabled}
      accessibilityRole="button"
      accessibilityLabel={entry.label}
      style={{ opacity: entry.disabled ? 0.45 : 1 }}
      className={`h-12 flex-row items-center justify-center gap-1.5 rounded-full px-4 ${grow ? 'min-w-0 flex-1' : ''} ${
        entry.primary ? 'bg-primary' : entry.destructive ? 'border border-destructive/40 bg-destructive/10' : 'border border-border bg-background'
      }`}
    >
      {entry.busy ? (
        <ActivityIndicator size="small" color={tint} />
      ) : entry.icon ? (
        React.createElement(entry.icon, { size: 15, color: tint })
      ) : null}
      <Text
        numberOfLines={1}
        className={`shrink text-[14px] font-semibold ${entry.primary ? 'text-primary-foreground' : entry.destructive ? 'text-destructive' : 'text-foreground'}`}
      >
        {entry.label}
      </Text>
    </PressableScale>
  );
}

/** A link in the tray to another page of the place you are in. */
export type DockLink = { key: string; label: string; icon?: string; route: string };

/**
 * The dock's row on a page with things to do, after Back: its first
 * entries, sharing the width (they ease into place as they change), and a
 * round button that opens the tray, its chevron turning with it. Nothing
 * scrolls sideways.
 */
export function DockActions({
  row,
  progress,
  filtered,
  onToggle,
  onArrange,
}: {
  row: DockEntry[];
  progress: SharedValue<number>;
  /** How many of the page's filters are on (`TrayToggle`). */
  filtered: number;
  onToggle: () => void;
  /** A hold on one of the row's actions arranges the dock. */
  onArrange?: () => void;
}) {
  return (
    <>
      {row.length ? (
        row.map((entry) => (
          <View key={entry.key} className="min-w-0 flex-1">
            <Chip entry={entry} grow onLongPress={onArrange} />
          </View>
        ))
      ) : (
        <View className="flex-1" />
      )}
      <TrayToggle progress={progress} onToggle={onToggle} filtered={filtered} />
    </>
  );
}

/** The round button that opens and closes the tray; its chevron follows the tray, also mid-swipe. */
export function TrayToggle({
  progress,
  onToggle,
  filtered = 0,
}: {
  progress: SharedValue<number>;
  onToggle: () => void;
  /** How many of the page's filters narrow it now: shown on the toggle, since they live in the tray. */
  filtered?: number;
}) {
  const colors = useThemeColors();
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${interpolate(progress.get(), [0, 1], [0, 180], Extrapolation.CLAMP)}deg` }] }));
  return (
    <PressableScale
      haptic
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={filtered ? `Search, filters (${filtered} on) and more actions` : 'Search and more actions'}
      className="h-12 w-12 items-center justify-center rounded-full border border-primary/35 bg-primary/10"
    >
      <Animated.View style={turn}>
        <ChevronUp size={20} color={colors.foreground} />
      </Animated.View>
      {filtered ? (
        <View className="absolute -right-0.5 -top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1">
          <Text className="text-[11px] font-bold text-primary-foreground">{filtered}</Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

function TrayLabel({ children }: { children: string }) {
  return <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{children}</Text>;
}

function FilterPill({ label, on, onPress, trailing }: { label: string; on: boolean; onPress: () => void; trailing?: React.ReactNode }) {
  return (
    <PressableScale
      haptic
      scaleTo={0.97}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      className={`h-9 max-w-full flex-row items-center gap-1 rounded-full border px-3.5 ${on ? 'border-primary bg-primary' : 'border-border bg-background'}`}
    >
      <Text numberOfLines={1} className={`shrink text-[13px] font-medium ${on ? 'text-primary-foreground' : 'text-foreground'}`}>
        {label}
      </Text>
      {trailing}
    </PressableScale>
  );
}

/**
 * The page's filters in the tray: a few choices laid out under their name;
 * the ones with a sheet of their own share a row, so the tray stays low
 * enough for a small phone. It stays open while you pick.
 */
function FilterSection({ filters, onClose }: { filters: DockFilter[]; onClose: () => void }) {
  const colors = useThemeColors();
  const sheets = filters.filter((filter) => filter.kind === 'sheet');
  const choices = filters.filter((filter) => filter.kind === 'one');
  return (
    <View className="gap-2">
      {sheets.length ? (
        <View className="gap-1.5">
          <TrayLabel>Filter by</TrayLabel>
          <View className="flex-row flex-wrap gap-1.5">
            {sheets.map((filter) => {
              const on = filterActive(filter);
              return (
                <FilterPill
                  key={filter.key}
                  label={filter.value ? `${filter.label}: ${filter.value}` : filter.label}
                  on={on}
                  onPress={() => {
                    onClose();
                    filter.onOpen();
                  }}
                  trailing={<ChevronDown size={14} color={on ? colors.primaryForeground : colors.mutedForeground} />}
                />
              );
            })}
          </View>
        </View>
      ) : null}
      {choices.map((filter) => (
        <View key={filter.key} className="gap-1.5">
          <TrayLabel>{filter.label}</TrayLabel>
          <View className="flex-row flex-wrap gap-1.5">
            {filter.options.map((option) => (
              <FilterPill key={option.key} label={option.label} on={option.key === filter.value} onPress={() => filter.onChange(option.key)} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * What a swipe up on the dock opens, above its row: search (which lists the
 * page's own actions first; hold it for the places), the entries the row has
 * no room for, and the other pages of the place you are in. It is laid out
 * whole and revealed from the bottom by the dock (`progress`), so a swipe
 * can hold it half open.
 */
export function DockTray({
  entries,
  filters = [],
  links,
  onSearch,
  onPlaces,
  onClose,
  onArrange,
}: {
  entries: DockEntry[];
  /** The page's filters (`useDockFilters`), under search. */
  filters?: DockFilter[];
  links: DockLink[];
  onSearch: () => void;
  onPlaces: () => void;
  onClose: () => void;
  /** Opens the sheet that arranges the dock for this kind of page. */
  onArrange?: () => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="gap-2 px-1 pb-2 pt-1">
      <View className="h-1 w-9 self-center rounded-full bg-muted-foreground/40" />
      <PressableScale
        haptic
        scaleTo={0.98}
        onPress={() => {
          onClose();
          onSearch();
        }}
        onLongPress={() => {
          onClose();
          onPlaces();
        }}
        accessibilityRole="search"
        accessibilityLabel="Search, starting with what to do here; hold to go somewhere else"
        className="h-12 flex-row items-center gap-2 rounded-full border border-primary/35 bg-primary/10 px-4"
      >
        <Search size={18} color={colors.foreground} />
        <Text numberOfLines={1} className="text-[15px] text-muted-foreground">
          Search
        </Text>
      </PressableScale>
      {filters.length ? <FilterSection filters={filters} onClose={onClose} /> : null}
      {entries.length ? (
        <View className="flex-row flex-wrap gap-1.5">
          {entries.map((entry) => (
            <Chip key={entry.key} entry={entry} onDone={onClose} />
          ))}
        </View>
      ) : null}
      {links.length ? (
        <View className="flex-row flex-wrap gap-1.5">
          {links.map((link) => (
            <PressableScale
              key={link.key}
              haptic
              scaleTo={0.97}
              onPress={() => {
                onClose();
                showPage(link.route);
              }}
              accessibilityRole="link"
              className="h-10 flex-row items-center gap-1.5 rounded-full border border-border/60 bg-card px-3.5"
            >
              <NamedIcon name={link.icon ?? 'layout-template'} size={14} color={colors.primary} />
              <Text numberOfLines={1} className="text-[13px] text-foreground">
                {link.label}
              </Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
      {onArrange ? (
        <PressableScale
          haptic
          scaleTo={0.97}
          onPress={() => {
            onClose();
            onArrange();
          }}
          accessibilityRole="button"
          accessibilityLabel="Arrange the dock for pages like this"
          className="h-9 flex-row items-center gap-1.5 self-center rounded-full px-3"
        >
          <ArrowUpDown size={14} color={colors.mutedForeground} />
          <Text className="text-[13px] text-muted-foreground">Arrange</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
