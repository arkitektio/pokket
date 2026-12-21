import { EntityPick, EntitySearch, searchesModule } from '@/components/search/EntitySearch';
import { SearchItem, SearchRow, SearchSectionHeader } from '@/components/search/SearchRow';
import { Text } from '@/components/ui/text';
import { App } from '@/lib/app/App';
import { profileDetail, profileTitle, StoredProfile } from '@/lib/arkitekt/fakts/profileStorageSchema';
import { MODULE_CATALOG, moduleByKey, moduleForPath, pathOf } from '@/lib/modules/catalog';
import { homePageLinks } from '@/lib/modules/layout';
import { iconFor, NamedIcon } from '@/lib/modules/registry';
import { useAvailableModules } from '@/lib/modules/useAvailableModules';
import { DOCK_HEIGHT, goToModule, useDockStore } from '@/lib/dock';
import { type PageAction, usePageContextOf } from '@/lib/pageContext';
import { isDetailPath, searchScope, searchTypeFor } from '@/lib/search/scope';
import { useMoreItems } from '@/components/navigation/MoreButton';
import { type CallStructure, objectForRoute, structureKindName } from '@/lib/lovekit/call/structures';
import { useActionsForQuery } from '@/lib/rekuest/api/graphql';
import { useRunOn } from '@/lib/rekuest/assign/useRunOn';
import { enterRise, GROW, selectHaptic, SHRINK } from '@/lib/motion';
import { afterReturningToApp, showDetail, showPage, switchPlace, usePageOnShow } from '@/lib/navigation';
import { scanRoute } from '@/lib/mikro/codes';
import { rankByFilter } from '@/lib/search/filter';
import { loadRecents, RecentEntry, recordRecent } from '@/lib/search/recents';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { Building2, ChevronRight, Globe, History, MessageCircle, Phone, Play, ScanLine, Search, Share2, X } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Pressable, ScrollView, SectionList, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toast } from 'sonner-native';

/** Local filtering waits this long after a keystroke — orkestrator's palette. */
const LOCAL_DEBOUNCE_MS = 100;
/** …and the server searches this much longer, from two characters on. */
const REMOTE_DEBOUNCE_MS = 250;
const MIN_TERM_LENGTH = 2;
const RECENTS_SHOWN = 8;
const PAGES_LIMIT = 10;

const useDebounced = <T,>(value: T, ms: number): T => {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
};

type Section = { title: string; data: SearchItem[] };

/** Stands in for the object while the page shows none: `useRunOn` needs one. */
const NO_OBJECT: CallStructure = { identifier: '', object: 0 };

/** The icon of each thing that can be done about any page (`useMoreItems`). */
const MORE_ICON: Record<string, typeof Share2> = { call: Phone, talk: MessageCircle, share: Share2 };

/** What the panel is laid out to, once grown. */
const PANEL_INSET = 8;

/**
 * Search — orkestrator's ⌘K palette, and the way to anything in pokket. It
 * grows out of the dock, as orkestrator's palette grows out of its search
 * pill (`usePaletteGrow`: same curves, same times), with the field where the
 * dock was, under the thumb, and shrinks back into the dock on its way out.
 * From the dock's place (`?places=1`) it opens without the keyboard, on the
 * places. With nothing typed: what you opened lately, the places, the pages
 * of the place you are in, other organizations. Typed: the same, ranked by the palette's own matcher
 * (`lib/search/filter.ts`), plus every module's pages, then what the
 * servers find — mail and finances — last, so late answers never move the
 * rows already under the thumb.
 */
export default function SearchScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const profileId = App.useActiveProfileId();
  const profiles = App.useProfiles();
  const { switchProfile } = App.useProfileActions();
  const connect = App.useConnect();
  const modules = useAvailableModules();

  // --- where it was opened from ---------------------------------------------
  const { route: onShow, title: onShowTitle } = usePageOnShow();
  const shownKey = useDockStore((state) => state.shownKey);
  const onShowPath = pathOf(onShow);
  const page = usePageContextOf(onShowPath);
  // A page about one thing starts with what can be done there, whether or not it lists actions itself.
  const detail = isDetailPath(onShowPath);
  const opened = React.useMemo(() => searchScope(onShowPath, shownKey, !!page || detail), [onShowPath, shownKey, page, detail]);
  // The more specific the page, the more specific its search: the dataset pages look for datasets only.
  const openedType = React.useMemo(() => searchTypeFor(onShowPath), [onShowPath]);
  // The chip in the field widens a step at a time: the kind of thing, its module, everything.
  const [widened, setWidened] = React.useState<0 | 1 | 2>(0);
  const wide = widened === 2;
  const scope = React.useMemo(() => (wide ? ({ kind: 'everything' } as const) : opened), [wide, opened]);
  const scoped = scope.kind === 'everything' ? null : scope.module;
  const searchType = widened === 0 ? openedType : null;
  const typeLabel = searchType ? (searchType.kindId && onShowTitle ? onShowTitle : searchType.label) : null;
  const setWide = (all: boolean) => setWidened(all || !scoped ? 2 : 1);

  const [query, setQuery] = React.useState('');
  const filter = useDebounced(query, LOCAL_DEBOUNCE_MS);
  const term = useDebounced(filter.trim(), REMOTE_DEBOUNCE_MS);
  const typed = filter.trim().length > 0;

  // What can be done about the thing on show: the actions that take it, and calling, chatting, sharing.
  const rekuest = App.usePotentialService('rekuest');
  const mikro = App.usePotentialService('mikro');
  const hereObject = React.useMemo(() => {
    const found = detail && rekuest ? objectForRoute(onShowPath) : null;
    return found && found.identifier !== '@rekuest/action' ? found : null;
  }, [detail, rekuest, onShowPath]);
  const { data: hereActions } = useActionsForQuery({
    variables: { identifier: hereObject?.identifier ?? '', search: term || undefined },
    skip: !hereObject,
    fetchPolicy: 'cache-and-network',
  });
  const { pick: runOnHere } = useRunOn(hereObject ?? NO_OBJECT);
  const { mounts: hereMounts, shown: hereItems } = useMoreItems(detail ? onShowPath : undefined);

  const [recents, setRecents] = React.useState<RecentEntry[]>([]);
  React.useEffect(() => {
    void loadRecents(profileId).then(setRecents);
  }, [profileId]);

  /** Leave search, then — back in the app frame — show a page or a detail. */
  const leaveTo = React.useCallback((show: () => void) => afterReturningToApp(show), []);

  const openRoute = React.useCallback(
    (route: string, label: string) => {
      void recordRecent(profileId, { kind: 'route', route, label, at: Date.now() });
      leaveTo(() => switchPlace(route));
    },
    [profileId, leaveTo],
  );

  /** A module's home is its page on Home. */
  const openModule = React.useCallback(
    (key: string, label: string) => {
      leaveTo(() => goToModule(key));
      void label;
    },
    [leaveTo],
  );

  /** What the page on show offers: opened over it, or done there. */
  const runAction = React.useCallback(
    (action: PageAction) => leaveTo(() => (action.route ? showPage(action.route) : action.run?.())),
    [leaveTo],
  );

  const openEntity = React.useCallback(
    (pick: EntityPick) => {
      void recordRecent(profileId, { kind: 'entity', ...pick, at: Date.now() });
      // A bank account, merchant or category opens the filtered bank page;
      // a message or transaction is a detail over the page on show.
      leaveTo(() => (pick.route.includes('?') ? switchPlace(pick.route) : showDetail(pick.route)));
    },
    [profileId, leaveTo],
  );

  const askSwitch = React.useCallback(
    (profile: StoredProfile) => {
      const stale = profile.status === 'stale';
      Alert.alert(
        `${stale ? 'Sign in to' : 'Switch to'} ${profileTitle(profile)}?`,
        stale ? 'This organization signed you out.' : profileDetail(profile) || undefined,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: stale ? 'Sign in again' : 'Switch',
            onPress: () => {
              router.back();
              const run = stale
                ? connect({
                    endpoint: profile.session.endpoint,
                    controller: new AbortController(),
                    replaceProfileId: profile.id,
                  })
                : switchProfile(profile.id);
              run.catch((error: Error) => toast.error(error.message));
            },
          },
        ],
      );
    },
    [connect, switchProfile],
  );

  const sections = React.useMemo<Section[]>(() => {
    const out: Section[] = [];
    const moduleLabel = (route: string) => moduleForPath(pathOf(route), MODULE_CATALOG)?.label;
    const inScope = (route: string) => !scoped || moduleForPath(pathOf(route), MODULE_CATALOG)?.key === scoped.key;

    // The page's own first: what can be done with the thing on show. Then the
    // actions that take it, then calling, chatting and sharing.
    if (scope.kind === 'page') {
      const actionRows: SearchItem[] = page
        ? rankByFilter(page.actions, (a) => [a.label, a.description ?? '', page.kind], filter).map((action) => ({
            key: `action:${action.key}`,
            title: action.label,
            description: action.description,
            icon: action.icon ?? ChevronRight,
            onSelect: () => runAction(action),
          }))
        : [];
      const kindName = hereObject ? structureKindName(hereObject.identifier).toLowerCase() : null;
      const remoteRows: SearchItem[] = hereObject
        ? (hereActions?.actions ?? []).map((action) => ({
            key: `run:${action.id}`,
            title: action.name,
            description: `Run on this ${kindName}`,
            icon: Play,
            onSelect: () => leaveTo(() => void runOnHere(action)),
          }))
        : [];
      const moreRows: SearchItem[] = rankByFilter(
        hereItems.filter((item) => item.key !== 'run' || !hereObject),
        (item) => [item.label],
        filter,
      ).map((item) => ({
        key: `here:${item.key}`,
        title: item.label,
        icon: MORE_ICON[item.key] ?? Play,
        onSelect: () => leaveTo(item.run),
      }));
      const rows = [...actionRows, ...remoteRows, ...moreRows];
      const title = page ? (page.title ? `${page.kind} · ${page.title}` : page.kind) : onShowTitle || 'Here';
      if (rows.length) out.push({ title, data: rows });
    }

    const scopedRecents = recents.filter((entry) => inScope(entry.route));
    if (!typed && scopedRecents.length > 0) {
      out.push({
        title: 'Recent',
        data: scopedRecents.slice(0, RECENTS_SHOWN).map((entry) => ({
          key: `recent:${entry.kind === 'entity' ? `entity:${entry.identifier}:${entry.id}` : `route:${entry.route}`}`,
          title: entry.label,
          description:
            entry.kind === 'entity' ? entry.description ?? moduleLabel(entry.route) : moduleLabel(entry.route),
          icon: History,
          onSelect: () =>
            entry.kind === 'entity'
              ? openEntity({
                  identifier: entry.identifier,
                  id: entry.id,
                  label: entry.label,
                  description: entry.description,
                  route: entry.route,
                })
              : openRoute(entry.route, entry.label),
        })),
      });
    }


    const moduleRows = scoped
      ? []
      : rankByFilter(modules, (m) => [m.label, m.key], filter).map((module) => ({
          key: `module:${module.key}`,
          title: module.label,
          description: module.status === 'invalid' ? 'Not connected' : undefined,
          icon: iconFor(module.icon),
          onSelect: () => openModule(module.key, module.label),
        }));
    if (moduleRows.length) out.push({ title: 'Go to', data: moduleRows });

    if (typed) {
      const links = modules.filter((module) => !scoped || module.key === scoped.key).flatMap((module) =>
        module.navLinks
          .filter((link) => !link.home)
          .map((link) => ({ module, link })),
      );
      const pageRows = rankByFilter(
        links,
        ({ module, link }) => [link.label, link.route, module.label, ...(link.keywords ?? [])],
        filter,
        PAGES_LIMIT,
      ).map(({ module, link }) => ({
        key: `page:${link.route}`,
        title: link.label,
        description: link.description ? `${module.label} · ${link.description}` : module.label,
        icon: iconFor(link.icon ?? module.icon),
        onSelect: () => openRoute(link.route, `${module.label} · ${link.label}`),
      }));
      if (pageRows.length) out.push({ title: scoped ? `In ${scoped.label}` : 'Pages', data: pageRows });
    }

    // Inside a module: its own, and "Search everything" at the bottom (`wideRow`).
    if (scoped) return out;

    const others = profiles.filter((p) => p.id !== profileId);
    const orgRows = rankByFilter(
      others,
      (p) => [`Switch to ${profileTitle(p)}`, profileDetail(p), 'organization', 'org', 'account'],
      filter,
    ).map((profile) => ({
      key: `org:${profile.id}`,
      title: `Switch to ${profileTitle(profile)}`,
      description: [profileDetail(profile), profile.status === 'stale' ? 'signed out' : null].filter(Boolean).join(' · '),
      icon: Building2,
      onSelect: () => askSwitch(profile),
    }));
    if (orgRows.length) out.push({ title: 'Organizations', data: orgRows });

    return out;
  }, [typed, recents, filter, modules, profiles, profileId, openRoute, openEntity, openModule, askSwitch, scope, scoped, page, runAction, hereObject, hereActions, hereItems, runOnHere, leaveTo, onShowTitle]);

  const first = sections[0]?.data[0];
  const searching = term.length >= MIN_TERM_LENGTH;
  const params = useLocalSearchParams<{ places?: string }>();
  const placesFirst = params.places === '1';

  // --- the unfold -----------------------------------------------------------
  const window = useWindowDimensions();
  const dock = useDockStore((state) => state.rect);
  const keyboard = useAnimatedKeyboard();
  const progress = useSharedValue(0);
  const [grown, setGrown] = React.useState(false);

  // Where it starts: the dock, or (before the dock ever measured) where it stands.
  const from = dock ?? {
    x: 12,
    y: window.height - insets.bottom - 8 - DOCK_HEIGHT,
    width: window.width - 24,
    height: DOCK_HEIGHT,
  };
  const dockBottom = window.height - (from.y + from.height);
  const top = insets.top + PANEL_INSET;

  React.useEffect(() => {
    progress.set(withTiming(1, GROW, (finished) => {
      if (finished) runOnJS(setGrown)(true);
    }));
  }, [progress]);

  // Every way out — Cancel, back, a pick — shrinks it into the dock first.
  const [leaving, setLeaving] = React.useState(false);
  usePreventRemove(!leaving, ({ repeat }) => {
    const go = () => {
      setLeaving(true);
      // Once the prevention is lifted, on the render after.
      requestAnimationFrame(repeat);
    };
    progress.set(withTiming(0, SHRINK, () => runOnJS(go)()));
  });

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panel = useAnimatedStyle(() => {
    const p = progress.value;
    const bottom = Math.max(dockBottom, keyboard.height.value + PANEL_INSET);
    return {
      left: interpolate(p, [0, 1], [from.x, PANEL_INSET]),
      right: interpolate(p, [0, 1], [window.width - from.x - from.width, PANEL_INSET]),
      bottom,
      top: interpolate(p, [0, 1], [window.height - bottom - from.height, top]),
      borderRadius: interpolate(p, [0, 1], [22, 28]),
    };
  });

  // --- what it holds with nothing typed --------------------------------------
  const here = scoped ?? (onShowPath === '/' ? (shownKey ? moduleByKey(shownKey) : undefined) : moduleForPath(onShowPath, MODULE_CATALOG));
  const herePages = React.useMemo(() => (here ? homePageLinks(here).flatMap((group) => group.links) : []), [here]);
  const recentSection = sections.find((section) => section.title === 'Recent');
  const orgSection = sections.find((section) => section.title === 'Organizations');
  const pageSection = scope.kind === 'page' && page ? sections[0] : undefined;

  const pick = (route: string, label: string) => {
    selectHaptic();
    openRoute(route, label);
  };

  // A module's pages, as rows: where to go from here, its own page on Home first.
  const herePagesBlock =
    here && scoped ? (
      <Animated.View entering={enterRise(1)} className="-mx-3">
        <View className="px-3">
          <Heading>In {here.label}</Heading>
        </View>
        <SearchRow
          item={{
            key: 'here:home',
            title: `${here.label} on Home`,
            description: 'What is going on in it',
            icon: iconFor(here.icon),
            onSelect: () => openModule(here.key, here.label),
          }}
        />
        {herePages.map((link) => (
          <SearchRow
            key={link.route}
            item={{
              key: `here:${link.route}`,
              title: link.label,
              description: link.description,
              icon: iconFor(link.icon ?? here.icon),
              onSelect: () => pick(link.route, `${here.label} · ${link.label}`),
            }}
          />
        ))}
      </Animated.View>
    ) : null;

  // Never stuck inside a module: everything is one row away, under what it found.
  const wideRow = scoped ? (
    <View className="pt-2">
      <SearchSectionHeader title="Elsewhere" />
      <SearchRow
        item={{
          key: 'wide',
          title: typed ? `Search everywhere for “${filter.trim()}”` : 'Search everything',
          description: 'Every module and organization',
          icon: Globe,
          onSelect: () => setWide(true),
        }}
      />
    </View>
  ) : null;

  const idle = (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerClassName="gap-5 px-4 pb-4 pt-5">
      {pageSection ? (
        <Animated.View entering={enterRise(0)} className="-mx-3">
          <View className="px-3">
            <Heading>{pageSection.title}</Heading>
          </View>
          {pageSection.data.map((item) => (
            <SearchRow key={item.key} item={item} />
          ))}
        </Animated.View>
      ) : null}

      {herePagesBlock}

      {recentSection ? (
        <Animated.View entering={enterRise(0)} className="gap-2">
          <Heading>Continue</Heading>
          <View className="flex-row flex-wrap gap-1.5">
            {recentSection.data.map((item) => (
              <Pressable
                key={item.key}
                onPress={item.onSelect}
                className="max-w-full flex-row items-center gap-1.5 rounded-full border border-border/60 bg-background/40 px-3 py-2 active:border-primary/40 active:bg-primary/10"
              >
                <Text numberOfLines={1} className="text-sm text-foreground">
                  {item.title}
                </Text>
                {item.description ? (
                  <Text numberOfLines={1} className="text-xs text-muted-foreground">
                    {item.description}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}

      <View className="gap-2">
        <Animated.View entering={enterRise(1)}>
          <Heading>Places</Heading>
        </Animated.View>
        <View className="flex-row flex-wrap">
          {modules.map((module, index) => {
            const on = module.key === here?.key;
            return (
              <Animated.View key={module.key} entering={enterRise(index + 2)} className="w-1/4 p-1">
                <Pressable
                  onPress={() => {
                    selectHaptic();
                    openModule(module.key, module.label);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={module.label}
                  accessibilityState={{ selected: on }}
                  className={`items-center gap-1.5 rounded-2xl py-2.5 active:bg-primary/10 ${
                    module.status === 'invalid' ? 'opacity-35' : ''
                  } ${on ? 'bg-background/80' : ''}`}
                >
                  {/* orkestrator's rail tile: recessed, the one you are in lifted out with a brand ring. */}
                  <View
                    className={`h-12 w-12 items-center justify-center rounded-xl border ${
                      on ? 'border-primary/40 bg-primary/15' : 'border-border/40 bg-background/30'
                    }`}
                  >
                    <NamedIcon name={module.icon} size={21} color={on ? colors.primary : colors.foreground} />
                  </View>
                  <Text numberOfLines={1} className={`text-xs ${on ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                    {module.label}
                  </Text>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </View>

      {here && !scoped && herePages.length ? (
        <Animated.View entering={enterRise(8)} className="gap-2">
          <Heading>In {here.label}</Heading>
          <View className="flex-row flex-wrap gap-1.5">
            {herePages.map((link) => (
              <Pressable
                key={link.route}
                onPress={() => pick(link.route, `${here.label} · ${link.label}`)}
                className="h-9 flex-row items-center gap-1.5 rounded-full border border-border/50 bg-muted/20 px-3 active:border-primary/30 active:bg-muted/50"
              >
                <NamedIcon name={link.icon ?? here.icon} size={14} color={colors.mutedForeground} />
                <Text className="text-sm text-foreground">{link.label}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}

      {wideRow ? <View className="-mx-3">{wideRow}</View> : null}

      {orgSection ? (
        <Animated.View entering={enterRise(9)} className="-mx-3">
          <View className="px-3">
            <Heading>Organizations</Heading>
          </View>
          {orgSection.data.map((item) => (
            <SearchRow key={item.key} item={item} />
          ))}
        </Animated.View>
      ) : null}
    </ScrollView>
  );

  const results = (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => <SearchSectionHeader title={section.title} />}
      renderItem={({ item }) => <SearchRow item={item} first={item === first} />}
      ListEmptyComponent={
        !searching ? (
          <Text className="px-6 pt-8 text-center text-sm text-muted-foreground">No results for “{filter.trim()}”</Text>
        ) : undefined
      }
      ListFooterComponent={
        <>
          {searching && (searchType || !scoped || searchesModule(scoped.key)) ? (
            <EntitySearch term={term} onPick={openEntity} only={scoped?.key} type={searchType} />
          ) : null}
          {wideRow}
        </>
      }
      contentContainerStyle={{ paddingBottom: 12, paddingTop: 4 }}
    />
  );

  return (
    <View className="flex-1">
      {hereMounts}
      <Animated.View style={backdrop} className="absolute inset-0 bg-black/60">
        <Pressable className="flex-1" onPress={() => router.back()} accessibilityLabel="Close search" />
      </Animated.View>

      <Animated.View
        style={[panel, { position: 'absolute', elevation: 12 }]}
        className="overflow-hidden border border-border bg-card shadow-2xl shadow-black"
      >
        {/* What it holds comes in once it has grown: nothing lays out while it moves. */}
        <View className="flex-1">{grown ? (typed ? results : idle) : null}</View>

        <View style={{ height: DOCK_HEIGHT }} className="flex-row items-center gap-1.5 border-t border-border/60 p-1.5">
          <View className="h-12 flex-1 flex-row items-center gap-2 rounded-2xl bg-background/60 px-3">
            <Search size={19} color={colors.mutedForeground} />
            {typeLabel || scoped ? (
              <Pressable
                onPress={() => setWide(!typeLabel)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={
                  typeLabel
                    ? `Searching ${typeLabel}. Search ${scoped?.label ?? 'everything'} instead`
                    : `Searching in ${scoped?.label}. Search everything instead`
                }
                className="max-w-[45%] flex-row items-center gap-1 rounded-full border border-primary/35 bg-primary/15 py-1 pl-2.5 pr-2"
              >
                <Text numberOfLines={1} className="shrink text-xs font-semibold text-foreground">
                  {typeLabel ?? scoped?.label}
                </Text>
                <X size={12} color={colors.mutedForeground} />
              </Pressable>
            ) : null}
            <TextInput
              autoFocus={!placesFirst}
              value={query}
              onChangeText={setQuery}
              placeholder={typeLabel ? `Search ${searchType?.kindId ? typeLabel : typeLabel.toLowerCase()}…` : scoped ? 'Search here…' : 'Search or go to…'}
              placeholderTextColor={colors.mutedForeground}
              returnKeyType="go"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="never"
              onSubmitEditing={() => first?.onSelect()}
              style={{ color: colors.foreground }}
              className="flex-1 py-2 text-base"
            />
            {query ? (
              <Pressable hitSlop={8} onPress={() => setQuery('')} accessibilityLabel="Clear">
                <X size={16} color={colors.mutedForeground} />
              </Pressable>
            ) : mikro ? (
              <Pressable
                hitSlop={8}
                onPress={() => leaveTo(() => showPage(scanRoute()))}
                accessibilityRole="button"
                accessibilityLabel="Scan a code"
              >
                <ScanLine size={18} color={colors.primary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="h-12 w-12 items-center justify-center rounded-2xl active:bg-muted"
          >
            <X size={20} color={colors.foreground} />
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <Text className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{children}</Text>;
}
