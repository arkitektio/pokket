import { FilterSheet, type FilterOption } from '@/components/calendar/FilterSheet';
import { useRecordedFilter } from '@/components/mikro/recording/RecordedFilter';
import { type DockFilter, useDockFilters } from '@/lib/dock';
import { useCollaborationsQuery, useMeQuery, useUsersQuery } from '@/lib/lok/api/graphql';
import { KindCategory, useCreatedWithAppsQuery, useGetEntityKindsQuery } from '@/lib/mikro/api/graphql';
import { homeRootFilter, NO_FILTERS, SPANS, SPECS, TIMES, type HomeFilterState, type Picked } from '@/lib/mikro/home/roots';
import { useToday } from '@/lib/useToday';
import * as React from 'react';

type Sheet = 'user' | 'collaboration' | 'app' | 'specimen';

const SHEETS: Record<Sheet, { label: string; any: string; none: string }> = {
  user: { label: 'Created by', any: 'Anyone', none: 'No one to pick.' },
  collaboration: { label: 'Collaboration', any: 'Any collaboration', none: 'There are no collaborations.' },
  app: { label: 'App', any: 'Any app', none: 'No app made anything yet.' },
  specimen: { label: 'Specimen', any: 'Any specimen', none: 'No kinds of specimens yet.' },
};

/** One sheet's choices, asked for only once it is opened. */
function PickSheet({ sheet, value, onPick, onClose }: { sheet: Sheet; value: Picked; onPick: (next: Picked) => void; onClose: () => void }) {
  const me = useMeQuery({ skip: sheet !== 'user', fetchPolicy: 'cache-first' });
  const users = useUsersQuery({ variables: { pagination: { limit: 200 } }, skip: sheet !== 'user', fetchPolicy: 'cache-and-network' });
  const collaborations = useCollaborationsQuery({ variables: { pagination: { limit: 100 } }, skip: sheet !== 'collaboration', fetchPolicy: 'cache-and-network' });
  const apps = useCreatedWithAppsQuery({ skip: sheet !== 'app', fetchPolicy: 'cache-and-network' });
  const kinds = useGetEntityKindsQuery({
    variables: { filters: { category: [KindCategory.Specimen] }, pagination: { limit: 100 } },
    skip: sheet !== 'specimen',
    fetchPolicy: 'cache-and-network',
  });
  const query = { user: users, collaboration: collaborations, app: apps, specimen: kinds }[sheet];
  const mine = me.data?.me.id;

  const options: FilterOption[] =
    sheet === 'user'
      ? (users.data?.users ?? [])
          .filter((user) => user.id !== mine)
          .map((user) => ({ value: user.id, label: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username }))
      : sheet === 'collaboration'
        ? (collaborations.data?.collaborations ?? []).map((one) => ({ value: one.key, label: one.name, detail: one.description ?? undefined }))
        : sheet === 'app'
          ? (apps.data?.createdWithApps ?? []).map((one) => ({ value: one.identifier, label: one.identifier, detail: `made ${one.count}` }))
          : (kinds.data?.entityKinds ?? []).map((kind) => ({ value: kind.id, label: kind.label, detail: kind.description ?? undefined }));
  const pinned = sheet === 'user' && mine ? { value: mine, label: 'Me' } : undefined;

  return (
    <FilterSheet
      visible
      title={SHEETS[sheet].label}
      anyLabel={SHEETS[sheet].any}
      options={options}
      pinned={pinned}
      none={query.error ? `Could not load them: ${query.error.message}` : query.loading ? 'Loading…' : SHEETS[sheet].none}
      value={value?.value ?? null}
      onChange={(next) => {
        const picked = next === null ? undefined : [...(pinned ? [pinned] : []), ...options].find((option) => option.value === next);
        onPick(picked ? { value: picked.value, label: picked.label } : null);
      }}
      onClose={onClose}
    />
  );
}

const labelOf = (options: readonly { key: string; label: string }[], key: string) => options.find((option) => option.key === key)?.label ?? key;

/**
 * Mikro's home filters, orkestrator's row in the dock's tray (a swipe up):
 * who made it, in which collaboration, with which app, what it is, of what
 * specimen, how it was recorded, and when. The name is typed on the page itself. `shown` is off
 * while another page of Home has the dock.
 */
export function useHomeFilters(shown: boolean) {
  const today = useToday();
  const [state, setState] = React.useState<HomeFilterState>(NO_FILTERS);
  const [search, setSearch] = React.useState('');
  const [sheet, setSheet] = React.useState<Sheet | null>(null);
  const recorded = useRecordedFilter();
  const set = (part: Partial<HomeFilterState>) => setState((was) => ({ ...was, ...part }));

  // The list asks once typing rests, not on every letter.
  React.useEffect(() => {
    const timer = setTimeout(() => setState((was) => (was.search === search ? was : { ...was, search })), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const sheets = (Object.keys(SHEETS) as Sheet[]).map(
    (key): DockFilter => ({ kind: 'sheet', key, label: SHEETS[key].label, value: state[key]?.label ?? null, onOpen: () => setSheet(key) }),
  );
  const choices: DockFilter[] = [
    { kind: 'one', key: 'spec', label: 'What', options: [...SPECS], value: state.spec, onChange: (key) => set({ spec: key as HomeFilterState['spec'] }) },
    { kind: 'one', key: 'span', label: 'When', options: [...SPANS], value: state.span, onChange: (key) => set({ span: key as HomeFilterState['span'] }) },
  ];
  if (state.span !== 'any') {
    choices.push({ kind: 'one', key: 'time', label: 'Counted from', options: [...TIMES], value: state.time, onChange: (key) => set({ time: key as HomeFilterState['time'] }) });
  }
  useDockFilters(shown ? [...sheets, recorded.filter, ...choices] : null);

  const chips = [
    ...(Object.keys(SHEETS) as Sheet[]).flatMap((key) => {
      const picked = state[key];
      return picked ? [{ key: key as string, label: picked.label, clear: () => set({ [key]: null }) }] : [];
    }),
    ...(recorded.label ? [{ key: 'recorded', label: recorded.label, clear: recorded.clear }] : []),
    ...(state.spec === 'any' ? [] : [{ key: 'spec', label: labelOf(SPECS, state.spec), clear: () => set({ spec: 'any' }) }]),
    ...(state.span === 'any' ? [] : [{ key: 'span', label: `${labelOf(TIMES, state.time)} ${labelOf(SPANS, state.span).toLowerCase()}`, clear: () => set({ span: 'any' }) }]),
  ];

  const filters = React.useMemo(() => homeRootFilter(state, today, recorded.read), [state, today, recorded.read]);
  return {
    filters,
    active: Object.keys(filters).length > 0,
    /** Only images are looked at by these, and the files they came from: a table has neither. */
    imagesOnly: state.spec !== 'any' || !!state.specimen || (state.span !== 'any' && state.time === 'acquired'),
    /** Asked how it was recorded: most data does not say. */
    recorded: !!recorded.read,
    chips,
    search,
    setSearch,
    clear: () => {
      setSearch('');
      setState(NO_FILTERS);
      recorded.clear();
    },
    sheet: (
      <>
        {sheet ? <PickSheet sheet={sheet} value={state[sheet]} onPick={(next) => set({ [sheet]: next })} onClose={() => setSheet(null)} /> : null}
        {recorded.sheet}
      </>
    ),
  };
}
