import { TaskRun, type RunOffers } from '@/components/rekuest/run/TaskRun';
import { PortValues } from '@/components/tasks/PortValues';
import { RekuestUnavailable, TasksLoadingState } from '@/components/tasks/states';
import { ProgressBar, useNow } from '@/components/tasks/status';
import { TaskTimeline } from '@/components/tasks/TaskTimeline';
import { DockSpacer } from '@/components/navigation/DockSpacer';
import { useAlertDialog } from '@/components/ui/alert-dialog';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { useDockAction, type DockAction } from '@/lib/dock';
import { usePageContext, type PageAction } from '@/lib/pageContext';
import { usePageTitle } from '@/lib/navigation';
import { actionRoute } from '@/lib/rekuest/assign/runOrAsk';
import { DetailTaskFragment, TaskEventKind, useDetailTaskQuery } from '@/lib/rekuest/api/graphql';
import { enterRise, selectHaptic, SPRING_SLIDE } from '@/lib/motion';
import { callFailure, useTaskCalls, type TaskControlKind } from '@/lib/rekuest/session/calls';
import {
  bucketColor,
  formatDuration,
  formatEventKind,
  formatTaskTime,
  isCancelable,
  isInterruptable,
  isLive,
  isPausable,
  isResumable,
  liveState,
} from '@/lib/rekuest/taskStatus';
import { historyAction } from '@/lib/rekuest/travel/historyAction';
import { useBlokTravel, type BlokTravel } from '@/lib/rekuest/travel/useBlokTravel';
import { useChildTaskStream, useTaskStream } from '@/lib/rekuest/useTaskStream';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Link, useLocalSearchParams } from 'expo-router';
import { Ban, Box, CornerLeftUp, OctagonX, Pause, Play, RotateCw } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { toast } from 'sonner-native';

/** Descendants get no events on the root stream; poll them while they run. */
const CHILD_POLL_MS = 3000;

function TaskActions({ task, travel, offers }: { task: DetailTaskFragment; travel: BlokTravel; offers: RunOffers }) {
  const dialog = useAlertDialog();
  // Over the app's caller session; what it does shows on the task as its events arrive.
  const calls = useTaskCalls();
  const control = (kind: TaskControlKind, failed: string) => () =>
    calls.control(kind, task.id).catch((error: unknown) => toast.error(callFailure(error, failed)));
  const cancel = control('CANCEL', 'The task could not be cancelled');
  const interrupt = control('INTERRUPT', 'The task could not be interrupted');
  const pause = control('PAUSE', 'The task could not be paused');
  const resume = control('RESUME', 'The task could not be resumed');

  const confirm = (title: string, message: string, label: string, run: () => unknown) =>
    dialog.show(title, message, [
      { label: 'Keep running', variant: 'cancel' },
      { label, variant: 'destructive', onPress: () => void run() },
    ]);

  // Go on or hold: the one thing to do now, while it can be done.
  const main: DockAction | null = isResumable(task)
    ? { label: 'Resume', icon: Play, run: () => void resume() }
    : isPausable(task)
      ? { label: 'Pause', icon: Pause, run: () => void pause() }
      : null;
  useDockAction(main);

  const actions: PageAction[] = [
    // Always there, as a link: the same action, starting from this task's inputs.
    { key: 'again', label: 'Run again', description: 'From these inputs', icon: RotateCw, route: actionRoute(task.action.id, { task: task.id }) },
  ];
  if (main?.label !== 'Pause' && isPausable(task)) actions.push({ key: 'pause', label: 'Pause', icon: Pause, run: () => void pause() });
  // What its bloks showed, at an earlier moment; the run drawn into its space.
  if (offers.history) actions.push(historyAction(travel, 'run'));
  if (offers.space)
    actions.push({ key: 'space', label: 'Open in space', short: 'Space', description: 'The run drawn into its room', icon: Box, route: `/spaces/${offers.space}?task=${task.id}` });
  if (isCancelable(task))
    actions.push({
      key: 'cancel',
      label: 'Cancel task',
      short: 'Cancel',
      icon: Ban,
      destructive: true,
      run: () => confirm('Cancel this task?', 'The agent is asked to stop it cleanly.', 'Cancel task', cancel),
    });
  if (isInterruptable(task))
    actions.push({
      key: 'interrupt',
      label: 'Interrupt task',
      short: 'Interrupt',
      icon: OctagonX,
      destructive: true,
      run: () => confirm('Interrupt this task?', 'The agent stops it at once, without cleaning up.', 'Interrupt', interrupt),
    });
  usePageContext({ kind: 'Task', title: task.action.name, actions });
  return null;
}

/** What it is and where it stands: the status line, and while it runs, how far it got. */
function TaskHero({ task }: { task: DetailTaskFragment }) {
  const colors = useThemeColors();
  const now = useNow(isLive(task));
  // Planned for later and not due yet: it has not started, so there is nothing to follow.
  const plannedFor = !task.isDone && task.notBefore && Date.parse(task.notBefore) > now ? task.notBefore : null;
  const live = isLive(task) && !plannedFor;
  const state = liveState(task.events, live);
  const color = bucketColor(task.latestEventKind, task.isDone);
  const started = new Date(task.createdAt).getTime();
  const ended = task.finishedAt ? new Date(task.finishedAt).getTime() : live ? now : null;
  const who = task.agent?.name ?? task.implementation?.interface ?? 'Unassigned';

  return (
    <View className="gap-4 px-4 pb-4 pt-2">
      <View className="flex-row items-center gap-2">
        <View style={{ backgroundColor: color }} className={`h-2 w-2 rounded-full ${live ? 'opacity-90' : ''}`} />
        <Text style={{ color }} numberOfLines={1} className="flex-1 text-sm font-medium">
          {plannedFor ? 'Planned' : formatEventKind(task.latestEventKind)} · {who}
        </Text>
        {ended != null ? (
          <Text className="text-sm tabular-nums text-muted-foreground">{formatDuration(ended - started)}</Text>
        ) : null}
      </View>
      {task.action.description ? (
        <Text numberOfLines={3} className="text-sm text-muted-foreground">
          {task.action.description}
        </Text>
      ) : null}
      {task.parent ? (
        <Link href={`/tasks/${task.parent.id}`} asChild>
          <Pressable className="flex-row items-center gap-1.5 self-start">
            <CornerLeftUp size={14} color={colors.primary} />
            <Text className="text-sm text-primary">Called by {task.parent.action.name}</Text>
          </Pressable>
        </Link>
      ) : null}
      {plannedFor ? (
        <Text className="text-sm text-muted-foreground">Starts {formatTaskTime(plannedFor)}</Text>
      ) : live ? (
        <View className="gap-2">
          <View className="flex-row items-baseline justify-between gap-3">
            <Text numberOfLines={1} className="flex-1 text-sm text-muted-foreground">
              {state.message ?? `Started ${formatTaskTime(task.createdAt)}`}
            </Text>
            {state.progress != null ? (
              <Text className="text-sm font-semibold tabular-nums text-foreground">{state.progress}%</Text>
            ) : null}
          </View>
          <ProgressBar value={state.progress} color={color} className="h-2.5" />
        </View>
      ) : state.error ? (
        <View style={{ backgroundColor: `${color}1a` }} className="rounded-2xl px-4 py-3">
          <Text selectable style={{ color }} className="text-sm">
            {state.error}
          </Text>
        </View>
      ) : (
        <Text className="text-sm text-muted-foreground">Started {formatTaskTime(task.createdAt)}</Text>
      )}
    </View>
  );
}

const TABS = ['Progress', 'Inputs', 'Outputs'] as const;
type Tab = (typeof TABS)[number];

/** The mockup's segmented control: the highlight slides to the tab chosen. */
function Tabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const [width, setWidth] = React.useState(0);
  const at = useSharedValue(TABS.indexOf(tab));
  React.useEffect(() => {
    at.set(withSpring(TABS.indexOf(tab), SPRING_SLIDE));
  }, [tab, at]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value * width) / TABS.length }] }));
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width - 8)}
      className="mx-4 mb-4 flex-row rounded-2xl bg-muted p-1"
    >
      {width ? (
        <Animated.View
          style={[{ position: 'absolute', top: 4, bottom: 4, left: 4, width: width / TABS.length }, pill]}
          className="rounded-xl bg-card"
        />
      ) : null}
      {TABS.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === name }}
          onPress={() => {
            if (tab !== name) selectHaptic();
            onChange(name);
          }}
          className="h-9 flex-1 items-center justify-center"
        >
          <Text className={`text-sm ${tab === name ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** What it gave back: each result it yielded, the newest first. */
function Outputs({ task }: { task: DetailTaskFragment }) {
  const results = task.events.filter((event) => event.kind === TaskEventKind.Yield && event.returns != null);
  if (results.length === 0) {
    return (
      <Text className="px-4 text-sm text-muted-foreground">
        {isLive(task) ? 'Nothing yet: results show here as it yields them.' : 'It gave nothing back.'}
      </Text>
    );
  }
  return (
    <View className="gap-3 px-4">
      {results.map((event) => (
        <Animated.View key={event.id} entering={enterRise()} className="gap-1.5">
          {results.length > 1 ? <Text className="text-xs text-muted-foreground">{formatTaskTime(event.createdAt)}</Text> : null}
          <View className="rounded-2xl border border-border bg-card px-4 py-1">
            <PortValues ports={task.action.returns} values={event.returns} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

function TaskContent({ id }: { id: string }) {
  const colors = useThemeColors();
  const [refreshing, setRefreshing] = React.useState(false);
  const [tab, setTab] = React.useState<Tab>('Progress');
  const { data, loading, error, refetch, startPolling, stopPolling } = useDetailTaskQuery({
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const task = data?.task;
  usePageTitle(task?.action.name ?? null);
  const travel = useBlokTravel();
  const [offers, setOffers] = React.useState<RunOffers>({ history: false, space: null });
  useTaskStream();
  useChildTaskStream(id);

  const pollChild = !!task?.parent && isLive(task);
  React.useEffect(() => {
    if (!pollChild) return;
    startPolling(CHILD_POLL_MS);
    return () => stopPolling();
  }, [pollChild, startPolling, stopPolling]);

  if (!task) {
    if (loading) return <TasksLoadingState message="Loading task…" />;
    return <Text className="p-4 text-sm text-destructive">{error?.message ?? 'Task not found.'}</Text>;
  }

  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refetch();
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        <TaskHero task={task} />
        {/* Its open ask, its action's own blok and the bloks it showed. */}
        <View className="px-4 pb-4">
          <TaskRun taskId={task.id} follow={!!task.parent} travel={travel} onOffers={setOffers} />
        </View>
        <Tabs tab={tab} onChange={setTab} />
        {tab === 'Progress' ? (
          <View className="px-4">
            <TaskTimeline task={task} />
          </View>
        ) : tab === 'Inputs' ? (
          <View className="mx-4 rounded-2xl border border-border bg-card px-4 py-1">
            <PortValues ports={task.action.args} values={task.args} />
          </View>
        ) : (
          <Outputs task={task} />
        )}
        <DockSpacer />
      </ScrollView>
      <TaskActions task={task} travel={travel} offers={offers} />
    </View>
  );
}

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<TasksLoadingState message="Connecting…" />}>
        <Guard.Rekuest fallback={<RekuestUnavailable />}>
          <TaskContent key={id} id={id} />
        </Guard.Rekuest>
      </Guard.Lok>
    </View>
  );
}
