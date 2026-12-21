import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { isDetailPath } from '@/lib/search/scope';
import type { DockAction } from '@/lib/dock';
import { type CallStructure, objectForRoute } from '@/lib/lovekit/call/structures';
import { showPage } from '@/lib/navigation';
import { type PageAction, usePageContextOf } from '@/lib/pageContext';
import { useActionsForQuery } from '@/lib/rekuest/api/graphql';
import { useRunOn } from '@/lib/rekuest/assign/useRunOn';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { useMoreItems } from '@/components/navigation/MoreButton';
import type { LucideIcon } from 'lucide-react-native';
import { ChevronDown, Ellipsis, Link2, MessageCircle, Phone, Play, Search, Zap } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';

/** How many of the actions that take the object the tray lists; search finds the rest. */
const REMOTE_SHOWN = 6;
/** How many entries stand in the dock's row; the others are a swipe up away. */
export const ROW_SHOWN = 2;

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
  run: () => void;
};

const MORE_ICONS: Record<string, LucideIcon> = { run: Play, call: Phone, talk: MessageCircle, share: Link2 };

/**
 * Everything the dock can do on a page with things to do, in order: the
 * page's main action (in the brand), its others, the first actions that take
 * its object, then its "…" (run any action on it, call, chat, share). The
 * first `ROW_SHOWN` stand in the row, the rest in the tray. `mounts` must be
 * rendered for the "…" entries to report themselves.
 */
export function useDockEntries(pathname: string, main: DockAction | null, enabled: boolean) {
  const { local, object } = usePageActions(pathname);
  const [remote, setRemote] = React.useState<DockEntry[]>([]);
  const { mounts, shown } = useMoreItems();

  const mainWord = main?.label ?? null;
  const entries: DockEntry[] = [
    ...(main
      ? [{ key: 'main', label: main.label, icon: main.icon, busy: main.busy, disabled: main.disabled, primary: true, run: main.run }]
      : []),
    ...local
      .filter((action) => shortLabel(action) !== mainWord)
      .map((action) => ({ key: `local:${action.key}`, label: shortLabel(action), icon: action.icon ?? Zap, run: () => runLocal(action) })),
    ...(object ? remote : []),
  ];
  const more: DockEntry[] = shown.map((item) => ({
    key: `more:${item.key}`,
    label: item.label,
    icon: MORE_ICONS[item.key] ?? Ellipsis,
    busy: item.busy,
    run: item.run,
  }));
  return {
    row: entries.slice(0, ROW_SHOWN),
    tray: [...entries.slice(ROW_SHOWN), ...more],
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
function Chip({ entry, grow, onDone }: { entry: DockEntry; grow?: boolean; onDone?: () => void }) {
  const colors = useThemeColors();
  const tint = entry.primary ? colors.primaryForeground : colors.primary;
  return (
    <PressableScale
      haptic
      scaleTo={0.97}
      onPress={() => {
        onDone?.();
        entry.run();
      }}
      disabled={entry.busy || entry.disabled}
      accessibilityRole="button"
      accessibilityLabel={entry.label}
      style={{ opacity: entry.disabled ? 0.45 : 1 }}
      className={`h-12 flex-row items-center justify-center gap-1.5 rounded-full px-4 ${grow ? 'min-w-0 flex-1' : ''} ${
        entry.primary ? 'bg-primary' : 'border border-border bg-background'
      }`}
    >
      {entry.busy ? (
        <ActivityIndicator size="small" color={tint} />
      ) : entry.icon ? (
        React.createElement(entry.icon, { size: 15, color: tint })
      ) : null}
      <Text
        numberOfLines={1}
        className={`shrink text-[14px] font-semibold ${entry.primary ? 'text-primary-foreground' : 'text-foreground'}`}
      >
        {entry.label}
      </Text>
    </PressableScale>
  );
}

/**
 * The dock's row on a page with things to do, after Back: its first
 * entries, sharing the width, and a round button that opens the tray (as
 * does a swipe up on the dock). Nothing scrolls sideways.
 */
export function DockActions({
  row,
  more,
  open,
  onToggle,
}: {
  row: DockEntry[];
  /** Whether the tray has anything besides search. */
  more: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const colors = useThemeColors();
  return (
    <>
      {row.length ? (
        row.map((entry) => <Chip key={entry.key} entry={entry} grow />)
      ) : (
        <View className="flex-1" />
      )}
      <PressableScale
        haptic
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Fewer actions' : more ? 'Search and more actions' : 'Search'}
        accessibilityState={{ expanded: open }}
        className="h-12 w-12 items-center justify-center rounded-full border border-primary/35 bg-primary/10"
      >
        {open ? <ChevronDown size={20} color={colors.foreground} /> : more ? <Ellipsis size={20} color={colors.foreground} /> : <Search size={18} color={colors.foreground} />}
      </PressableScale>
    </>
  );
}

/**
 * What a swipe up on the dock opens, above its row: search (which lists the
 * page's own actions first; hold it for the places), then the entries the
 * row has no room for.
 */
export function DockTray({
  entries,
  onSearch,
  onPlaces,
  onClose,
}: {
  entries: DockEntry[];
  onSearch: () => void;
  onPlaces: () => void;
  onClose: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Animated.View
      entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(100).reduceMotion(ReduceMotion.System)}
      className="gap-2 px-1 pb-2 pt-1"
    >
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
      {entries.length ? (
        <View className="flex-row flex-wrap gap-1.5">
          {entries.map((entry) => (
            <Chip key={entry.key} entry={entry} onDone={onClose} />
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}
