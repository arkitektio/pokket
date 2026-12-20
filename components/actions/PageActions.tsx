import { MoreButton } from '@/components/navigation/MoreButton';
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
import { Play, Search, Zap } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

/** How many of the actions that take the object stand in the dock; search finds the page's own. */
const REMOTE_SHOWN = 3;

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

/** A button in the dock's row: an icon and a word. `primary` is the page's main action, in the brand. */
function Chip({
  icon,
  label,
  onPress,
  busy,
  disabled,
  primary,
}: {
  icon?: typeof Play;
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  primary?: boolean;
}) {
  const colors = useThemeColors();
  const tint = primary ? colors.primaryForeground : colors.primary;
  return (
    <PressableScale
      haptic
      scaleTo={0.97}
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ opacity: disabled ? 0.45 : 1 }}
      className={`h-10 flex-row items-center gap-1.5 rounded-xl px-3 ${primary ? 'bg-primary' : 'border border-border bg-background'}`}
    >
      {busy ? <ActivityIndicator size="small" color={tint} /> : icon ? React.createElement(icon, { size: 14, color: tint }) : null}
      <Text numberOfLines={1} className={`max-w-[96px] text-[13px] font-semibold ${primary ? 'text-primary-foreground' : 'text-foreground'}`}>
        {label}
      </Text>
    </PressableScale>
  );
}

function RemoteChips({ object }: { object: CallStructure }) {
  const { data } = useActionsForQuery({
    variables: { identifier: object.identifier },
    fetchPolicy: 'cache-and-network',
  });
  const { pick, assigning } = useRunOn(object);
  return (
    <>
      {(data?.actions ?? []).slice(0, REMOTE_SHOWN).map((action) => (
        <Chip key={action.id} icon={Play} label={action.name} busy={assigning} onPress={() => void pick(action)} />
      ))}
    </>
  );
}

/**
 * The dock on a page with things to do (a detail page), after Back: a small
 * search that grows into search (which lists the page's own actions first),
 * then the actions in a word each: the page's main one in the brand, its
 * others, the first actions that take its object, and its "…" (call, chat,
 * share). Scrolls sideways.
 */
export function DockActions({
  pathname,
  main,
  onSearch,
}: {
  pathname: string;
  main: DockAction | null;
  onSearch: () => void;
}) {
  const colors = useThemeColors();
  const { local, object } = usePageActions(pathname);
  const mainWord = main?.label ?? null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Clipped to the dock's own curve, with room at both ends.
      style={{ height: 48 }}
      className="min-w-0 flex-1 overflow-hidden rounded-2xl"
      contentContainerStyle={{ gap: 6, alignItems: 'center', paddingHorizontal: 4 }}
    >
      <PressableScale
        haptic
        onPress={onSearch}
        accessibilityRole="search"
        accessibilityLabel="Search, starting with what to do here"
        className="h-10 w-10 items-center justify-center rounded-xl border border-primary/35 bg-primary/10"
      >
        <Search size={16} color={colors.foreground} />
      </PressableScale>
      {main ? (
        <Chip primary icon={main.icon} label={main.label} busy={main.busy} disabled={main.disabled} onPress={main.run} />
      ) : null}
      {local
        .filter((action) => shortLabel(action) !== mainWord)
        .map((action) => (
          <Chip key={action.key} icon={action.icon ?? Zap} label={shortLabel(action)} onPress={() => runLocal(action)} />
        ))}
      {object ? <RemoteChips object={object} /> : null}
      <View>
        <MoreButton variant="dock" />
      </View>
    </ScrollView>
  );
}
