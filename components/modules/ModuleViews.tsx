import { AgentStrip } from '@/components/agents/AgentStrip';
import { RoomRow } from '@/components/alpaka/RoomRow';
import { AccountStrip } from '@/components/bank/AccountStrip';
import { TransactionRow } from '@/components/bank/TransactionRow';
import { TaskCard } from '@/components/calendar/CalendarItems';
import { CallRow } from '@/components/calls/CallRow';
import { InviteRow } from '@/components/calls/InviteRow';
import { ThreadRow } from '@/components/mail/ThreadRow';
import { CategoryTabs } from '@/components/mikro/knowledge/CategoryTabs';
import { CardPairs, EntityRow, KindCard } from '@/components/mikro/knowledge/KnowledgeCards';
import { RecentData } from '@/components/mikro/home/RecentData';
import { MikroRow } from '@/components/mikro/MikroRow';
import { useDockStore } from '@/lib/dock';
import { useToday } from '@/lib/useToday';
import { describeElektroDataset, describeExperiment, describeNeuronModel } from '@/components/elektro/rows';
import { HomeEmpty, HomeError, HomeLoading } from '@/components/navigation/ModuleHome';
import { TaskRow } from '@/components/tasks/TaskRow';
import { Text } from '@/components/ui/text';
import { useRecentRoomsQuery } from '@/lib/alpaka/api/graphql';
import { rankRecentRooms } from '@/lib/alpaka/chat/recentRooms';
import { Guard } from '@/lib/app/App';
import { useListBankAccountsQuery, useListTransactionsQuery } from '@/lib/bank/api/graphql';
import { TRANSACTION_VIEWS } from '@/lib/bank/views';
import { useBugReportsQuery, usePendingMembershipRequestsQuery } from '@/lib/lok/api/graphql';
import { useIsAdmin } from '@/lib/lok/roles';
import { reportLine } from '@/components/lok/reports';
import { type ListThreadFragment, useListThreadsQuery } from '@/lib/kuvert/api/graphql';
import { markThreadRead, trashThread, useKuvertClient } from '@/lib/kuvert/mailOps';
import { StreamKind, useListCallsQuery, useListStreamsQuery } from '@/lib/lovekit/api/graphql';
import { useCallInvites } from '@/lib/lovekit/call/invites';
import { useElektroHomeQuery } from '@/lib/elektro/api/graphql';
import { KindCategory, Ordering as MikroOrdering, useGetEntitiesQuery, useGetEntityKindsQuery } from '@/lib/mikro/api/graphql';
import { dayLabel } from '@/lib/mikro/format';
import { CATEGORY_HINT, CATEGORY_PLURAL } from '@/lib/mikro/knowledge';
import { enterRise, layoutSpring } from '@/lib/motion';
import { switchPlace, showDetail } from '@/lib/navigation';
import { Ordering, useLabCalendarQuery, useListTasksQuery } from '@/lib/rekuest/api/graphql';
import { dateKey } from '@/lib/rekuest/calendar/calendarView';
import { calendarItems, itemsOnDay } from '@/lib/rekuest/calendar/items';
import { addDays } from '@/lib/rekuest/calendar/scheduleTime';
import { useTaskStream } from '@/lib/rekuest/useTaskStream';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Activity, Bug, ChevronRight, Mic, Radio, UserPlus } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { toast } from 'sonner-native';

/**
 * Each module's view on Home: what is going on in it right now — the
 * phone's take on orkestrator's `slot: "home"` page sections (HomeTasks and
 * the like), one module per page of Home's pager. Every view is guarded by
 * its module's service (the pager does that), so its query only runs where
 * the service is up.
 */

/** A block of a module's view; "See all" goes to the place, history starting over. */
export function ModuleSection({ title, more, children }: { title: string; more?: string; children: React.ReactNode }) {
  const colors = useThemeColors();
  return (
    <View>
      <View className="mb-2 flex-row items-center justify-between px-4">
        <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
        {more ? (
          <Pressable onPress={() => switchPlace(more)} hitSlop={8} className="flex-row items-center gap-0.5 active:opacity-60">
            <Text className="text-xs font-medium text-primary">See all</Text>
            <ChevronRight size={12} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Rows rising in one after another, and making room when one arrives. */
function Rows<T>({ items, keyOf, render }: { items: readonly T[]; keyOf: (item: T) => string; render: (item: T) => React.ReactNode }) {
  return (
    <View className="mx-4 overflow-hidden rounded-2xl border border-border/60 bg-card">
      {items.map((item, index) => (
        <Animated.View key={keyOf(item)} entering={enterRise(index)} layout={layoutSpring}>
          {render(item)}
        </Animated.View>
      ))}
    </View>
  );
}

const failed = (what: string, error: { message: string } | undefined, retry: () => unknown) => (
  <HomeError what={what} error={error ?? { message: 'No answer.' }} onRetry={() => void retry()} />
);

// --- tasks -------------------------------------------------------------------

function TasksView() {
  useTaskStream();
  const running = useListTasksQuery({
    variables: { filter: { isDone: false, rootIsnull: true }, ordering: [{ createdAt: Ordering.Desc }], pagination: { limit: 8, offset: 0 } },
    fetchPolicy: 'cache-and-network',
  });
  const done = useListTasksQuery({
    variables: { filter: { isDone: true, rootIsnull: true }, ordering: [{ createdAt: Ordering.Desc }], pagination: { limit: 4, offset: 0 } },
    fetchPolicy: 'cache-and-network',
  });
  if (!running.data && !done.data) return running.loading ? <HomeLoading /> : failed('tasks', running.error, running.refetch);
  const live = running.data?.tasks ?? [];
  const finished = done.data?.tasks ?? [];
  return (
    <>
      <AgentStrip />
      <ModuleSection title="Running" more="/tasks?view=running">
        {live.length ? (
          <Rows items={live} keyOf={(t) => t.id} render={(t) => <TaskRow task={t} />} />
        ) : (
          <HomeEmpty title="Nothing running">Run an action and follow it here.</HomeEmpty>
        )}
      </ModuleSection>
      {finished.length ? (
        <ModuleSection title="Just finished" more="/tasks?view=finished">
          <Rows items={finished} keyOf={(t) => t.id} render={(t) => <TaskRow task={t} />} />
        </ModuleSection>
      ) : null}
    </>
  );
}

// --- calendar ----------------------------------------------------------------

/** How many days Home's calendar page looks ahead, today included. */
const CALENDAR_DAYS = 7;

const dayTitle = (day: Date, index: number) =>
  index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

/**
 * What is planned today and in the days after: today always (saying so when
 * it is free), then each coming day that holds something, its heading
 * opening that day on the calendar.
 */
function CalendarView() {
  // The same until the day turns, and so is the query's range.
  const start = useToday();
  const days = React.useMemo(() => Array.from({ length: CALENDAR_DAYS }, (_, index) => addDays(start, index)), [start]);
  const range = React.useMemo(
    () => ({ start: days[0]!.toISOString(), end: addDays(days[days.length - 1]!, 1).toISOString() }),
    [days],
  );
  const { data, previousData, loading, error, refetch } = useLabCalendarQuery({ variables: range, fetchPolicy: 'cache-and-network' });
  const tasks = (data ?? previousData)?.calendar;
  const byDay = React.useMemo(() => {
    const items = calendarItems(tasks ?? []);
    return days.map((day) => ({ day, entries: itemsOnDay(items, day) }));
  }, [tasks, days]);
  if (!tasks) return loading ? <HomeLoading /> : failed('the calendar', error, refetch);
  const [today, ...coming] = byDay;
  return (
    <>
      <ModuleSection title="Today" more="/calendar">
        {today!.entries.length ? (
          <View>
            {today!.entries.map(({ item, part }) => (
              <TaskCard key={item.key} item={item} part={part} />
            ))}
          </View>
        ) : (
          <HomeEmpty title="Nothing planned today">Plan an action from the calendar, or from an action’s page.</HomeEmpty>
        )}
      </ModuleSection>
      {coming.map(({ day, entries }, index) =>
        entries.length ? (
          <ModuleSection key={day.toDateString()} title={dayTitle(day, index + 1)} more={`/calendar?date=${dateKey(day)}`}>
            <View>
              {entries.map(({ item, part }) => (
                <TaskCard key={item.key} item={item} part={part} />
              ))}
            </View>
          </ModuleSection>
        ) : null,
      )}
    </>
  );
}

// --- chat --------------------------------------------------------------------

function ChatView() {
  const { data, loading, error, refetch } = useRecentRoomsQuery({ variables: { pagination: { limit: 6 } }, fetchPolicy: 'cache-and-network' });
  const rooms = React.useMemo(() => rankRecentRooms(data?.rooms ?? []), [data]);
  if (!data) return loading ? <HomeLoading /> : failed('chats', error, refetch);
  return (
    <ModuleSection title="Recent rooms" more="/alpaka">
      {rooms.length ? (
        <Rows items={rooms} keyOf={(r) => r.id} render={(r) => <RoomRow room={r} />} />
      ) : (
        <HomeEmpty title="No chats yet">Start one from Chat.</HomeEmpty>
      )}
    </ModuleSection>
  );
}

// --- calls -------------------------------------------------------------------

function CallsView() {
  const { data, loading, error, refetch } = useListCallsQuery({
    variables: { filter: { live: true }, pagination: { limit: 10 } },
    pollInterval: 15_000,
    fetchPolicy: 'cache-and-network',
  });
  const invites = useCallInvites();
  if (!data) return loading ? <HomeLoading /> : failed('calls', error, refetch);
  return (
    <>
      {invites.length ? (
        <ModuleSection title="Asked to join">
          <Rows items={invites} keyOf={(i) => i.id} render={(i) => <InviteRow invite={i} />} />
        </ModuleSection>
      ) : null}
      <ModuleSection title="In progress" more="/calls">
        {data.calls.length ? (
          <Rows items={data.calls} keyOf={(c) => c.id} render={(c) => <CallRow call={c} />} />
        ) : (
          <HomeEmpty title="No calls right now">A call about a task or a thread starts from its “…”.</HomeEmpty>
        )}
      </ModuleSection>
    </>
  );
}

// --- mail --------------------------------------------------------------------

function MailView() {
  const client = useKuvertClient();
  const { data, loading, error, refetch } = useListThreadsQuery({
    variables: { filters: { unread: true }, pagination: { limit: 6, offset: 0 } },
    fetchPolicy: 'cache-and-network',
  });
  const onTrash = React.useCallback(
    (thread: ListThreadFragment) => void trashThread(client, thread.id).then(() => toast.success('Moved to Trash'), () => undefined),
    [client],
  );
  const onToggleRead = React.useCallback(
    (thread: ListThreadFragment) =>
      void markThreadRead(client, thread.id, thread.unreadCount > 0 || thread.unread).catch(() => undefined),
    [client],
  );
  if (!data) return loading ? <HomeLoading /> : failed('mail', error, refetch);
  return (
    <ModuleSection title="Unread" more="/mail?box=unread">
      {data.threads.length ? (
        <Rows
          items={data.threads}
          keyOf={(t) => t.id}
          render={(t) => <ThreadRow thread={t} onTrash={onTrash} onToggleRead={onToggleRead} />}
        />
      ) : (
        <HomeEmpty title="All caught up">Nothing unread in any mailbox.</HomeEmpty>
      )}
    </ModuleSection>
  );
}

// --- bank --------------------------------------------------------------------

const RECENT_BOOKINGS = TRANSACTION_VIEWS.find((view) => view.key === 'recent') ?? TRANSACTION_VIEWS[0];

function BankView() {
  const accounts = useListBankAccountsQuery({ fetchPolicy: 'cache-and-network' });
  const { data, loading, error, refetch } = useListTransactionsQuery({
    variables: { ...RECENT_BOOKINGS.variables(), pagination: { limit: 6, offset: 0 } },
    fetchPolicy: 'cache-and-network',
  });
  if (!data) return loading ? <HomeLoading /> : failed('bookings', error, refetch);
  return (
    <>
      {accounts.data?.bankAccounts.length ? <AccountStrip accounts={accounts.data.bankAccounts} /> : null}
      <ModuleSection title="Latest bookings" more="/bank">
        {data.transactions.length ? (
          <Rows items={data.transactions} keyOf={(t) => t.id} render={(t) => <TransactionRow transaction={t} />} />
        ) : (
          <HomeEmpty title="No bookings yet">Link a bank from Bank.</HomeEmpty>
        )}
      </ModuleSection>
    </>
  );
}

// --- mikro -------------------------------------------------------------------

/** Mikro on Home: orkestrator's Mikro home, its filters in the dock's tray while this page is shown. */
function MikroView({ header }: ListProps) {
  const shown = useDockStore((state) => state.shownKey === 'mikro');
  return <RecentData header={header} shown={shown} />;
}

// --- elektro -----------------------------------------------------------------

function ElektroView() {
  const { data, loading, error, refetch } = useElektroHomeQuery({ fetchPolicy: 'cache-and-network' });
  if (!data) return loading ? <HomeLoading /> : failed('elektro', error, refetch);
  if (!data.arrayDatasets.length && !data.neuronModels.length && !data.experiments.length) {
    return <HomeEmpty title="Nothing recorded or modelled yet">Upload recordings or build a neuron model on the desktop and it shows up here.</HomeEmpty>;
  }
  return (
    <>
      {data.arrayDatasets.length ? (
        <ModuleSection title="Recent datasets" more="/elektro/arraydatasets">
          <Rows items={data.arrayDatasets.slice(0, 5)} keyOf={(d) => d.id} render={(d) => <MikroRow {...describeElektroDataset(d)} />} />
        </ModuleSection>
      ) : null}
      {data.neuronModels.length ? (
        <ModuleSection title="Recent neuron models" more="/elektro/neuronmodels">
          <Rows items={data.neuronModels.slice(0, 4)} keyOf={(m) => m.id} render={(m) => <MikroRow {...describeNeuronModel(m)} />} />
        </ModuleSection>
      ) : null}
      {data.experiments.length ? (
        <ModuleSection title="Recent experiments" more="/elektro/experiments">
          <Rows items={data.experiments.slice(0, 4)} keyOf={(e) => e.id} render={(e) => <MikroRow {...describeExperiment(e)} />} />
        </ModuleSection>
      ) : null}
    </>
  );
}

// --- knowledge -----------------------------------------------------------------

/** How many kinds of a category Home shows; the rest are on the kinds page. */
const KINDS_SHOWN = 12;

/**
 * Knowledge on Home, as orkestrator's knowledge page: the kinds of one
 * category (specimens, structures, reagents), pinned first, each with how
 * many there are; under them what was recorded last.
 */
function KnowledgeView() {
  const [category, setCategory] = React.useState<KindCategory>(KindCategory.Specimen);
  const kinds = useGetEntityKindsQuery({
    variables: { filters: { category: [category] }, ordering: [{ label: MikroOrdering.Asc }], pagination: { limit: 60 } },
    fetchPolicy: 'cache-and-network',
  });
  const recent = useGetEntitiesQuery({
    variables: { filters: { category: [category] }, ordering: [{ createdAt: MikroOrdering.Desc }], pagination: { limit: 4 } },
    fetchPolicy: 'cache-and-network',
  });
  const all = kinds.data?.entityKinds ?? [];
  const pinned = all.filter((kind) => kind.pinned);
  const rest = all.filter((kind) => !kind.pinned).slice(0, KINDS_SHOWN);

  return (
    <>
      <View className="gap-2 px-4">
        <CategoryTabs active={category} onSelect={setCategory} />
        <Text className="px-1 text-xs text-muted-foreground">{CATEGORY_HINT[category]}</Text>
      </View>
      {!kinds.data ? (
        kinds.loading ? <HomeLoading /> : failed('kinds', kinds.error, kinds.refetch)
      ) : !all.length ? (
        <HomeEmpty title={`No ${CATEGORY_PLURAL[category].toLowerCase()} yet`}>Kinds of things are made on the desktop.</HomeEmpty>
      ) : (
        <>
          {pinned.length ? (
            <ModuleSection title="Pinned">
              <CardPairs items={pinned} keyOf={(kind) => kind.id} render={(kind) => <KindCard kind={kind} />} />
            </ModuleSection>
          ) : null}
          {rest.length ? (
            <ModuleSection title={pinned.length ? 'All kinds' : CATEGORY_PLURAL[category]} more="/mikro/entitykinds">
              <CardPairs items={rest} keyOf={(kind) => kind.id} render={(kind) => <KindCard kind={kind} />} />
            </ModuleSection>
          ) : null}
        </>
      )}
      {recent.data?.entities.length ? (
        <ModuleSection title="Recently recorded" more="/mikro/entities">
          <Rows
            items={recent.data.entities}
            keyOf={(entity) => entity.id}
            render={(entity) => <EntityRow entity={entity} trailing={dayLabel(entity.createdAt)} />}
          />
        </ModuleSection>
      ) : null}
    </>
  );
}

// --- streams -----------------------------------------------------------------

function StreamsView() {
  const colors = useThemeColors();
  const { data, loading, error, refetch } = useListStreamsQuery({ variables: { pagination: { limit: 50 } }, fetchPolicy: 'cache-and-network' });
  if (!data) return loading ? <HomeLoading /> : failed('streams', error, refetch);
  const live = data.streams.filter((stream) => stream.live);
  return (
    <ModuleSection title="Live" more="/streams">
      {live.length ? (
        <Rows
          items={live}
          keyOf={(s) => s.id}
          render={(stream) => {
            const Icon = stream.kind === StreamKind.Audio ? Mic : stream.kind === StreamKind.Data ? Activity : Radio;
            return (
              <Pressable
                onPress={() => showDetail(`/stream/${stream.id}`)}
                className="flex-row items-center gap-3 border-b border-border/60 px-4 py-3 active:bg-muted"
              >
                <Icon size={18} color={colors.primary} />
                <View className="flex-1">
                  <Text numberOfLines={1} className="text-base text-foreground">
                    {stream.title}
                  </Text>
                  <Text numberOfLines={1} className="text-xs text-muted-foreground">
                    {stream.agent.user.preferredUsername ?? stream.agent.user.sub} · {stream.agent.name}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.mutedForeground} />
              </Pressable>
            );
          }}
        />
      ) : (
        <HomeEmpty title="Nothing live">No agent is streaming right now.</HomeEmpty>
      )}
    </ModuleSection>
  );
}

// --- team ----------------------------------------------------------------------

/**
 * Team on Home: what waits on an admin (people asking to join), then the bug
 * reports still open. Its people are on its own page.
 */
function TeamView() {
  const admin = useIsAdmin();
  const requests = usePendingMembershipRequestsQuery({ skip: !admin, fetchPolicy: 'cache-and-network' });
  const reports = useBugReportsQuery({ variables: { filters: { resolved: false }, pagination: { limit: 5 } }, fetchPolicy: 'cache-and-network' });
  if (!reports.data) return reports.loading ? <HomeLoading /> : failed('team', reports.error, reports.refetch);
  const asking = requests.data?.membershipRequests ?? [];
  const open = reports.data.bugReports;
  if (!asking.length && !open.length) {
    return <HomeEmpty title="Nothing waiting">Nobody is asking to join, and no bug report is open. Your people are under Team.</HomeEmpty>;
  }
  return (
    <>
      {asking.length ? (
        <ModuleSection title="Asking to join" more="/team">
          <Rows
            items={asking.slice(0, 5)}
            keyOf={(r) => r.id}
            render={(r) => <MikroRow href={`/team/members/${r.user.id}`} icon={UserPlus} title={r.user.username} detail={r.reason ?? 'Asks to join'} />}
          />
        </ModuleSection>
      ) : null}
      {open.length ? (
        <ModuleSection title="Open bug reports" more="/team/bugreports">
          <Rows items={open} keyOf={(r) => r.id} render={(r) => <MikroRow href={`/team/bugreports/${r.id}`} icon={Bug} title={r.title || 'Untitled report'} detail={reportLine(r)} />} />
        </ModuleSection>
      ) : null}
    </>
  );
}

// --- the registry ------------------------------------------------------------

/** What a module needs up before its view may query, outermost first. */
type Guarded = { view: React.ComponentType; guards: ((props: { fallback?: React.ReactNode; children: React.ReactNode }) => React.ReactNode)[] };

const VIEWS: Record<string, Guarded> = {
  tasks: { view: TasksView, guards: [Guard.Rekuest] },
  calendar: { view: CalendarView, guards: [Guard.Rekuest] },
  chat: { view: ChatView, guards: [Guard.Alpaka] },
  calls: { view: CallsView, guards: [Guard.Lovekit, Guard.Livekit] },
  mail: { view: MailView, guards: [Guard.Kuvert] },
  bank: { view: BankView, guards: [Guard.Bank] },
  knowledge: { view: KnowledgeView, guards: [Guard.Mikro] },
  elektro: { view: ElektroView, guards: [Guard.Elektro] },
  team: { view: TeamView, guards: [] },
  streams: { view: StreamsView, guards: [Guard.Lovekit] },
};

/** What a view that is a list of its own is given: what the page has above it, to scroll along. */
type ListProps = { header: React.ReactNode };

/**
 * Views that go on for as long as they are scrolled: they are the page's
 * scroll themselves, so only what is in sight is drawn.
 */
const LISTS: Record<string, { view: React.ComponentType<ListProps>; guards: Guarded['guards'] }> = {
  mikro: { view: MikroView, guards: [Guard.Mikro] },
};

export const isModuleList = (moduleKey: string) => moduleKey in LISTS;

/** Whether a module shows what is going on in it on Home (lokate and Settings only have their pages). */
export const hasModuleView = (moduleKey: string) => moduleKey in VIEWS || isModuleList(moduleKey);

const UNAVAILABLE = <HomeEmpty title="Not connected">This organization’s server for it is not answering. Long-press it in Places for details.</HomeEmpty>;

const inGuards = (guards: Guarded['guards'], fallback: React.ReactNode, view: React.ReactNode) => (
  <Guard.Lok>{guards.reduceRight<React.ReactNode>((inner, G) => <G fallback={fallback}>{inner}</G>, view)}</Guard.Lok>
);

/** A module's view, inside its guards; nothing for a module without one (its pages are listed under it). */
export function ModuleView({ moduleKey }: { moduleKey: string }) {
  const entry = VIEWS[moduleKey];
  if (!entry) return null;
  const View_ = entry.view;
  return inGuards(entry.guards, UNAVAILABLE, <View_ />);
}

/** A view that is the page's scroll (`isModuleList`), under `header`. */
export function ModuleList({ moduleKey, header }: { moduleKey: string } & ListProps) {
  const entry = LISTS[moduleKey];
  if (!entry) return null;
  const View_ = entry.view;
  const fallback = (
    <ScrollView contentContainerClassName="gap-6 pb-10 pt-4" showsVerticalScrollIndicator={false}>
      {header}
      {UNAVAILABLE}
    </ScrollView>
  );
  return inGuards(entry.guards, fallback, <View_ header={header} />);
}
