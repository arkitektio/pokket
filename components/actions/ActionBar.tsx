import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { type CallStructure, objectForRoute, structureKindName } from '@/lib/lovekit/call/structures';
import { showPage } from '@/lib/navigation';
import { type PageAction, usePageContextOf } from '@/lib/pageContext';
import { type ObjectActionFragment, useActionsForQuery } from '@/lib/rekuest/api/graphql';
import { useRunOn } from '@/lib/rekuest/assign/useRunOn';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { usePathname } from 'expo-router';
import { ChevronRight, Play, Search, X, Zap } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';

/** How many of the actions that take the object stand in the row; the rest are found by searching. */
const REMOTE_SHOWN = 3;

const runLocal = (action: PageAction) => (action.route ? showPage(action.route) : action.run?.());

const matches = (term: string, ...texts: (string | null | undefined)[]) => {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = texts.filter(Boolean).join(' ').toLowerCase();
  return words.every((word) => haystack.includes(word));
};

/** One button in the row: an icon and a word. `primary` wears the brand. */
function Chip({ icon, label, onPress, busy }: { icon: typeof Play; label: string; onPress: () => void; busy?: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="h-9 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-3 active:bg-muted"
    >
      {busy ? <ActivityIndicator size="small" color={colors.primary} /> : React.createElement(icon, { size: 14, color: colors.primary })}
      <Text numberOfLines={1} className="max-w-[160px] text-[13px] font-medium text-foreground">
        {label}
      </Text>
    </Pressable>
  );
}

/** A result in the panel: what it is, a line on it. */
function ResultRow({ icon, title, detail, onPress, disabled }: { icon: typeof Play; title: string; detail?: string | null; onPress: () => void; disabled?: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} className="flex-row items-center gap-3 px-4 py-2.5 active:bg-muted">
      {React.createElement(icon, { size: 15, color: colors.primary })}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14px] text-foreground">
          {title}
        </Text>
        {detail ? (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {detail}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={14} color={colors.mutedForeground} />
    </Pressable>
  );
}

const PanelHeading = ({ title }: { title: string }) => (
  <Text className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
);

/** The actions that take the object, for the row (the first few) or the panel (by search). */
function useRemote(object: CallStructure | null, search: string, skip: boolean) {
  const { data, loading } = useActionsForQuery({
    variables: { identifier: object?.identifier ?? '', search: search || undefined },
    skip: skip || !object,
    fetchPolicy: 'cache-and-network',
  });
  return { actions: data?.actions ?? [], loading: loading && !data };
}

function RemoteChips({ object }: { object: CallStructure }) {
  const { actions } = useRemote(object, '', false);
  const { pick, assigning } = useRunOn(object);
  return (
    <>
      {actions.slice(0, REMOTE_SHOWN).map((action) => (
        <Chip key={action.id} icon={Play} label={action.name} busy={assigning} onPress={() => void pick(action)} />
      ))}
    </>
  );
}

function RemoteResults({ object, search, onDone }: { object: CallStructure; search: string; onDone: () => void }) {
  const colors = useThemeColors();
  const { actions, loading } = useRemote(object, search, false);
  const { pick, assigning } = useRunOn(object);
  return (
    <>
      <PanelHeading title={`Run on this ${structureKindName(object.identifier).toLowerCase()}`} />
      {loading ? <ActivityIndicator className="py-3" color={colors.primary} /> : null}
      {actions.map((action: ObjectActionFragment) => (
        <ResultRow
          key={action.id}
          icon={Play}
          title={action.name}
          detail={action.description ?? (action.args.length > 1 ? 'Asks for more before it runs' : 'Runs at once')}
          disabled={assigning}
          onPress={() => void pick(action, onDone)}
        />
      ))}
      {!loading && !actions.length ? (
        <Text className="px-4 pb-2 text-sm text-muted-foreground">{search ? `No action matches “${search}”.` : 'No action takes one yet.'}</Text>
      ) : null}
    </>
  );
}

/**
 * What can be done with the thing on show, as a row of buttons under its
 * header (orkestrator's object menu, laid out): first a small search, then
 * the page's own actions (Lineage, Show derived, New…), then the first
 * actions that take it. The search opens in the row, and a panel under it
 * lists everything that matches, the page's own first.
 */
export function ActionBar() {
  const colors = useThemeColors();
  const pathname = usePathname();
  const [own] = React.useState(pathname);
  const page = usePageContextOf(own);
  const rekuest = App.usePotentialService('rekuest');
  const object = React.useMemo(() => {
    const found = objectForRoute(own);
    return found && found.identifier !== '@rekuest/action' ? found : null;
  }, [own]);
  const remote = !!rekuest && !!object;
  const [open, setOpen] = React.useState(false);
  const [term, setTerm] = React.useState('');
  const [search, setSearch] = React.useState('');
  React.useEffect(() => {
    const timeout = setTimeout(() => setSearch(term.trim()), 250);
    return () => clearTimeout(timeout);
  }, [term]);

  const local = page?.actions ?? [];
  if (!local.length && !remote) return null;
  const close = () => {
    setOpen(false);
    setTerm('');
  };
  const found = local.filter((action) => matches(term, action.label, action.description));

  return (
    <View className="pb-1 pt-2">
      {open ? (
        <View className="mx-4 h-9 flex-row items-center gap-2 rounded-full border border-primary/50 bg-card px-3">
          <Search size={14} color={colors.mutedForeground} />
          <TextInput
            value={term}
            onChangeText={setTerm}
            autoFocus
            placeholder={`Actions for this ${page?.kind?.toLowerCase() ?? 'page'}…`}
            placeholderTextColor={colors.mutedForeground}
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => {
              if (found[0]) {
                close();
                runLocal(found[0]);
              }
            }}
            style={{ color: colors.foreground, paddingVertical: 0 }}
            className="flex-1 text-[13px]"
          />
          <Pressable onPress={close} hitSlop={8} accessibilityLabel="Close">
            <X size={14} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="search"
            accessibilityLabel="Search actions"
            className="h-9 w-9 items-center justify-center rounded-full border border-border bg-card active:bg-muted"
          >
            <Search size={15} color={colors.mutedForeground} />
          </Pressable>
          {local.map((action) => (
            <Chip key={action.key} icon={action.icon ?? Zap} label={action.label} onPress={() => runLocal(action)} />
          ))}
          {remote && object ? <RemoteChips object={object} /> : null}
        </ScrollView>
      )}
      {open ? (
        <View className="mx-4 mt-2 overflow-hidden rounded-2xl border border-border bg-card pb-2">
          {found.length ? (
            <>
              <PanelHeading title={page?.title ? `${page.kind} · ${page.title}` : (page?.kind ?? 'Here')} />
              {found.map((action) => (
                <ResultRow
                  key={action.key}
                  icon={action.icon ?? Zap}
                  title={action.label}
                  detail={action.description}
                  onPress={() => {
                    close();
                    runLocal(action);
                  }}
                />
              ))}
            </>
          ) : null}
          {remote && object ? <RemoteResults object={object} search={search} onDone={close} /> : null}
          {!found.length && !remote ? <Text className="px-4 py-3 text-sm text-muted-foreground">Nothing matches “{term}”.</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
