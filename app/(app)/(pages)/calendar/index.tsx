import { BookingRequests, DayRuns } from '@/components/calendar/Bookings';
import { TaskCard } from '@/components/calendar/CalendarItems';
import { FilterChip, type FilterOption, FilterSheet } from '@/components/calendar/FilterSheet';
import { MonthGrid } from '@/components/calendar/MonthGrid';
import { PlanSheet } from '@/components/calendar/PlanSheet';
import { DockSpacer } from '@/components/navigation/DockSpacer';
import { RekuestUnavailable, TasksLoadingState } from '@/components/tasks/states';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import {
  AgentKind,
  useCalendarRunsQuery,
  useCalendarThingsQuery,
  useLabCalendarQuery,
  usePlannableAgentsQuery,
  useResourceBookingsQuery,
} from '@/lib/rekuest/api/graphql';
import { dateKey, dateOfKey, stepAnchor, viewDays, viewHolds, viewTitle } from '@/lib/rekuest/calendar/calendarView';
import { calendarItems, itemsOnDay, mergeTasks, nextQuarter, plannable, runsByDay, type Thing, thingKey, thingOfKey } from '@/lib/rekuest/calendar/items';
import { ALL, scheduleFilters } from '@/lib/rekuest/calendar/scheduleFilters';
import { addDays, sameDay, startOfDay } from '@/lib/rekuest/calendar/scheduleTime';
import { usePageTitle } from '@/lib/navigation';
import { type PageAction, usePageContext } from '@/lib/pageContext';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { cn } from '@/lib/utils';
import { router, useLocalSearchParams } from 'expo-router';
import { AppWindow, Box, Boxes, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Play, User } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';

type Params = {
  view?: string;
  date?: string;
  person?: string;
  app?: string;
  thing?: string;
  resource?: string;
  runs?: string;
  plan?: string;
};

/** A phone shows a month or a week of days, and the picked day's list under them. */
const VIEWS = ['month', 'week'] as const;
type PhoneView = (typeof VIEWS)[number];
const VIEW_LABEL: Record<PhoneView, string> = { month: 'Month', week: 'Week' };

type Filter = 'person' | 'app' | 'thing' | 'resource';

/** Where a plan from the picked day starts: the next quarter hour today (or for a day gone by), nine o'clock on a day to come. */
const planStartFor = (day: Date, now: Date) => {
  if (startOfDay(day) > startOfDay(now)) {
    const at = startOfDay(day);
    at.setHours(9);
    return at;
  }
  return nextQuarter(now.getTime());
};

const set = (params: Partial<Params>) => router.setParams(params);

function Calendar({ params, planning, onPlan }: { params: Params; planning: boolean; onPlan: (open: boolean) => void }) {
  const colors = useThemeColors();
  const view: PhoneView = params.view === 'week' ? 'week' : 'month';
  const today = startOfDay(new Date());
  const selected = React.useMemo(() => dateOfKey(params.date) ?? startOfDay(new Date()), [params.date]);
  const days = React.useMemo(() => viewDays(view, selected), [view, selected]);
  const range = React.useMemo(
    () => ({ start: days[0]!.toISOString(), end: addDays(days[days.length - 1]!, 1).toISOString() }),
    [days],
  );
  const person = params.person ?? null;
  const app = params.app ?? null;
  const labThing = params.thing ?? null;
  const thing = thingOfKey(params.resource);
  const showRuns = params.runs !== '0';
  const [filtering, setFiltering] = React.useState<Filter | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const agents = usePlannableAgentsQuery({ fetchPolicy: 'cache-and-network' });
  const labThings = useCalendarThingsQuery({ fetchPolicy: 'cache-and-network' });
  const [first, second] = scheduleFilters(person, app, labThing);
  const calendar = useLabCalendarQuery({ variables: { ...range, ...first, ...thing }, fetchPolicy: 'cache-and-network' });
  const more = useLabCalendarQuery({ variables: { ...range, ...second, ...thing }, skip: !second, fetchPolicy: 'cache-and-network' });
  // What can be picked as a booking: whatever is booked in view, and the thing picked.
  const booked = useResourceBookingsQuery({ variables: range, fetchPolicy: 'cache-and-network' });
  const personSub = plannable(agents.data).find((candidate) => candidate.id === person)?.user?.sub;
  const runs = useCalendarRunsQuery({
    variables: { ...range, user: personSub },
    skip: !showRuns || (!!person && person !== ALL && !personSub),
    fetchPolicy: 'cache-and-network',
  });

  const firstTasks = (calendar.data ?? calendar.previousData)?.calendar;
  const secondTasks = second ? (more.data ?? more.previousData)?.calendar : undefined;
  const items = React.useMemo(() => calendarItems(mergeTasks(firstTasks, secondTasks) ?? []), [firstTasks, secondTasks]);
  const counts = React.useMemo(() => new Map(days.map((day) => [day.toDateString(), itemsOnDay(items, day).length])), [days, items]);
  const runsOf = React.useMemo(
    () => runsByDay((runs.data ?? runs.previousData)?.tasks ?? [], days),
    [runs.data, runs.previousData, days],
  );
  const runCounts = React.useMemo(() => new Map([...runsOf].map(([key, list]) => [key, list.length])), [runsOf]);
  const onDay = React.useMemo(() => itemsOnDay(items, selected), [items, selected]);

  const [personOptions, appOptions] = React.useMemo(() => {
    const option = (candidate: { id: string; name: string; active: boolean }): FilterOption => ({ value: candidate.id, label: candidate.name });
    const candidates = plannable(agents.data);
    return [
      candidates.filter((candidate) => candidate.kind === AgentKind.Human).map(option),
      candidates.filter((candidate) => candidate.kind !== AgentKind.Human).map((candidate) => ({ ...option(candidate), detail: candidate.active ? undefined : 'offline now' })),
    ];
  }, [agents.data]);
  const thingOptions = React.useMemo<FilterOption[]>(
    () => (labThings.data?.agents ?? []).map((candidate) => ({ value: candidate.id, label: candidate.name, detail: candidate.thing?.label ?? undefined })),
    [labThings.data],
  );
  const bookingOptions = React.useMemo<FilterOption[]>(() => {
    const things = new Map<string, Thing>(
      (booked.data ?? booked.previousData)?.bookings.map((booking) => [thingKey(booking), { identifier: booking.identifier, object: booking.object }]),
    );
    if (thing) things.set(thingKey(thing), thing);
    return [...things].map(([value, candidate]) => ({ value, label: `${candidate.identifier} #${candidate.object}` }));
  }, [booked.data, booked.previousData, thing]);

  const labelOf = (options: readonly FilterOption[], value: string | null, all: string) =>
    value == null ? null : value === ALL ? all : (options.find((option) => option.value === value)?.label ?? value);

  const error = calendar.error ?? (second ? more.error : undefined);
  const named = [person, app].filter((value): value is string => !!value && value !== ALL);

  const go = (next: Date) => set({ date: sameDay(next, today) ? undefined : dateKey(next) });
  const step = (by: number) => {
    const next = stepAnchor(view, selected, by);
    // Back to today's month or week: today again.
    go(viewHolds(view, next, today) ? today : next);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([calendar.refetch(), second ? more.refetch() : null, showRuns ? runs.refetch() : null]);
    } finally {
      setRefreshing(false);
    }
  };

  const sheets: Record<Filter, { title: string; any: string; options: FilterOption[]; pinned?: FilterOption; value: string | null }> = {
    person: { title: 'Person', any: 'Any person', options: personOptions, pinned: { value: ALL, label: 'All people' }, value: person },
    app: { title: 'App', any: 'Any app', options: appOptions, pinned: { value: ALL, label: 'All apps' }, value: app },
    thing: { title: 'Thing', any: 'Any thing', options: thingOptions, value: labThing },
    resource: { title: 'Booking', any: 'Anything booked', options: bookingOptions, value: params.resource ?? null },
  };
  const sheet = filtering ? sheets[filtering] : null;

  return (
    <>
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View className="flex-row items-center gap-1 px-2 pt-2">
          <Pressable hitSlop={8} onPress={() => step(-1)} accessibilityLabel={view === 'month' ? 'A month back' : 'A week back'} className="p-2">
            <ChevronLeft size={22} color={colors.foreground} />
          </Pressable>
          <Text numberOfLines={1} className="flex-1 text-center text-base font-semibold tabular-nums text-foreground">
            {viewTitle(view, selected)}
          </Text>
          <Pressable hitSlop={8} onPress={() => step(1)} accessibilityLabel={view === 'month' ? 'A month on' : 'A week on'} className="p-2">
            <ChevronRight size={22} color={colors.foreground} />
          </Pressable>
          <View className="flex-row rounded-full border border-border p-0.5">
            {VIEWS.map((candidate) => (
              <Pressable
                key={candidate}
                accessibilityRole="radio"
                accessibilityState={{ selected: candidate === view }}
                onPress={() => set({ view: candidate === 'month' ? undefined : candidate })}
                className={cn('rounded-full px-3 py-1', candidate === view && 'bg-primary')}
              >
                <Text className={cn('text-xs font-medium', candidate === view ? 'text-primary-foreground' : 'text-foreground')}>
                  {VIEW_LABEL[candidate]}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="grow-0" contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          <FilterChip icon={User} label="Person" value={labelOf(personOptions, person, 'All people')} onPress={() => setFiltering('person')} />
          <FilterChip icon={AppWindow} label="App" value={labelOf(appOptions, app, 'All apps')} onPress={() => setFiltering('app')} />
          <FilterChip icon={Box} label="Thing" value={labelOf(thingOptions, labThing, '')} onPress={() => setFiltering('thing')} />
          <FilterChip icon={Boxes} label="Booking" value={labelOf(bookingOptions, params.resource ?? null, '')} onPress={() => setFiltering('resource')} />
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: showRuns }}
            accessibilityLabel="Show what people started each day"
            onPress={() => set({ runs: showRuns ? '0' : undefined })}
            className={cn('flex-row items-center gap-1.5 rounded-full border px-3 py-1.5', showRuns ? 'border-primary bg-primary/10' : 'border-border bg-card')}
          >
            <Play size={14} color={showRuns ? colors.primary : colors.mutedForeground} />
            <Text className={cn('text-sm', showRuns ? 'font-medium text-primary' : 'text-foreground')}>Runs</Text>
          </Pressable>
        </ScrollView>

        <BookingRequests />

        <MonthGrid
          days={days}
          month={view === 'month' ? selected : null}
          selected={selected}
          counts={counts}
          runs={showRuns ? runCounts : undefined}
          onSelect={go}
        />

        <View className="mt-2 flex-row items-center border-t border-border px-4 pb-1 pt-3">
          <Text className="flex-1 text-sm font-semibold text-foreground">
            {selected.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
          {calendar.loading && !firstTasks ? <Text className="text-xs text-muted-foreground">Loading…</Text> : null}
        </View>
        {error ? <Text className="px-4 py-1 text-sm text-destructive">Could not load the calendar: {error.message}</Text> : null}
        {onDay.map(({ item, part }) => (
          <TaskCard key={item.key} item={item} part={part} />
        ))}
        {firstTasks && onDay.length === 0 ? (
          <Pressable onPress={() => onPlan(true)} className="mx-4 my-1 rounded-lg border border-dashed border-border px-3 py-4 active:bg-muted">
            <Text className="text-center text-sm text-muted-foreground">Nothing planned. Tap to plan something.</Text>
          </Pressable>
        ) : null}
        {showRuns ? <DayRuns runs={runsOf.get(selected.toDateString())} /> : null}
        <DockSpacer />
      </ScrollView>

      {sheet && filtering ? (
        <FilterSheet
          visible
          title={sheet.title}
          anyLabel={sheet.any}
          options={sheet.options}
          pinned={sheet.pinned}
          value={sheet.value}
          onChange={(value) => set({ [filtering]: value ?? undefined })}
          onClose={() => setFiltering(null)}
        />
      ) : null}
      <PlanSheet
        visible={planning}
        start={planStartFor(selected, new Date())}
        agent={named.length === 1 ? named[0] : undefined}
        onClose={() => onPlan(false)}
      />
    </>
  );
}

/**
 * The lab's calendar, after orkestrator's CalendarPage: planned tasks (for a
 * time, or booking something), the runs people started, and what others
 * booked me for. A month or a week of days on top, the picked day's list
 * below; Plan in the dock plans a task from that day. `?plan` opens Plan.
 */
export default function CalendarScreen() {
  const params = useLocalSearchParams<Params>();
  const [open, setOpen] = React.useState(false);
  usePageTitle('Calendar');
  // Asked for in the address (a link's Plan): open until closed, which clears it.
  const planning = open || params.plan != null;
  const onPlan = React.useCallback((next: boolean) => {
    setOpen(next);
    if (!next) router.setParams({ plan: undefined });
  }, []);
  const picked = dateOfKey(params.date);
  const actions: PageAction[] = [{ key: 'plan', label: 'Plan a task', short: 'Plan', icon: CalendarPlus, run: () => onPlan(true) }];
  if (picked && !sameDay(picked, new Date()))
    actions.push({ key: 'today', label: 'Today', icon: CalendarDays, run: () => router.setParams({ date: undefined }) });
  usePageContext({ kind: 'Calendar', title: 'Calendar', actions });

  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<TasksLoadingState message="Connecting…" />}>
        <Guard.Rekuest fallback={<RekuestUnavailable />}>
          <Calendar params={params} planning={planning} onPlan={onPlan} />
        </Guard.Rekuest>
      </Guard.Lok>
    </View>
  );
}
