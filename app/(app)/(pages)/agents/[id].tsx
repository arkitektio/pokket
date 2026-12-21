import { ActionLogo } from '@/components/actions/ActionLogo';
import { AgentMark, agentPresence, agentTone } from '@/components/agents/AgentCard';
import { AgentSceneBackdrop } from '@/components/agents/AgentScene';
import { MaterializedBlokRow } from '@/components/blok/MaterializedBlokRow';
import { RecentTasks } from '@/components/tasks/RecentTasks';
import { RekuestUnavailable, TasksLoadingState } from '@/components/tasks/states';
import { useAlertDialog } from '@/components/ui/alert-dialog';
import { Aurora } from '@/components/ui/aurora';
import { DockSpacer } from '@/components/navigation/DockSpacer';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { showDetail, usePageTitle } from '@/lib/navigation';
import { usePageContext, type PageAction } from '@/lib/pageContext';
import { implementationRoute } from '@/lib/rekuest/agents/routes';
import {
  type AgentImplementationFragment,
  ComponentContext,
  type DetailAgentFragment,
  useBounceAgentMutation,
  useDetailAgentQuery,
  useListMaterializedBloksQuery,
  useListTasksQuery,
  usePinAgentMutation,
} from '@/lib/rekuest/api/graphql';
import { callFailure, useTaskCalls } from '@/lib/rekuest/session/calls';
import { formatTaskTime } from '@/lib/rekuest/taskStatus';
import { useAgentStream } from '@/lib/rekuest/useAgentStream';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { type Href, Link, useLocalSearchParams } from 'expo-router';
import { Box, ChevronRight, OctagonX, Pin, PinOff, Play, RefreshCw } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { toast } from 'sonner-native';

/** How tall the agent's own 3D view stands behind its name. */
const SCENE_HEIGHT = 260;

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View className="gap-2">
    <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
    {children}
  </View>
);

/** Facts about the agent, a label and a value each; the ones without a value are left out. */
const Facts = ({ facts }: { facts: [string, string | null | undefined][] }) => (
  <View className="overflow-hidden rounded-xl border border-border bg-card">
    {facts
      .filter((fact): fact is [string, string] => Boolean(fact[1]))
      .map(([label, value], index) => (
        <View key={label} className={`flex-row justify-between gap-4 px-4 py-2.5 ${index > 0 ? 'border-t border-border' : ''}`}>
          <Text className="text-sm text-muted-foreground">{label}</Text>
          <Text selectable numberOfLines={1} className="flex-1 text-right text-sm text-foreground">
            {value}
          </Text>
        </View>
      ))}
  </View>
);

/** One thing the agent can run, opening the form that runs it there. */
function ImplementationRow({ implementation: i, connected }: { implementation: AgentImplementationFragment; connected: boolean }) {
  const colors = useThemeColors();
  return (
    <Link href={implementationRoute(i.id) as Href} asChild>
      <Pressable className="flex-row items-center gap-3 border-b border-border bg-background px-4 py-3 active:bg-muted">
        <View className={`h-9 w-9 items-center justify-center rounded-full ${connected ? 'bg-primary/10' : 'bg-muted'}`}>
          {i.action.logo ? (
            <ActionLogo action={i.action} className="h-6 w-6" />
          ) : (
            <Play size={15} color={connected ? colors.primary : colors.mutedForeground} />
          )}
        </View>
        <View className="flex-1 gap-0.5">
          <Text numberOfLines={1} className="text-base font-medium text-foreground">
            {i.action.name}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {i.action.description || i.interface}
          </Text>
        </View>
        <ChevronRight size={16} color={colors.mutedForeground} />
      </Pressable>
    </Link>
  );
}

/** A small label beside the status: pinned, supervised, out of step. */
const Badge = ({ children }: { children: React.ReactNode }) => (
  <Text className="rounded-full border border-border bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground">{children}</Text>
);

/** "2.4 GiB" from mebibytes. */
const mib = (value?: number | null) => (value ? (value >= 1024 ? `${(value / 1024).toFixed(1)} GiB` : `${value} MiB`) : null);

/** What it runs on, in one line: CPUs, memory and GPUs, as far as it said. */
const hardwareLine = (hardware: DetailAgentFragment['hardware']): string | null => {
  if (!hardware) return null;
  const parts = [
    hardware.cpuCount ? `${hardware.cpuCount} CPUs` : null,
    mib(hardware.memoryMib),
    ...hardware.gpus.map((gpu) => [gpu.name, mib(gpu.memoryMib)].filter(Boolean).join(' ')),
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

/** What it holds: its states and its memory shelf. */
const holdsLine = (agent: DetailAgentFragment): string | null => {
  const parts = [
    agent.states.length ? `${agent.states.length} state${agent.states.length === 1 ? '' : 's'}` : null,
    agent.memoryShelve ? agent.memoryShelve.name || 'memory' : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

/** Its name, its logo, and whether it is there: over its own 3D view when it has one. */
function AgentHero({ agent }: { agent: DetailAgentFragment }) {
  const tone = agent.blocked ? 'text-destructive' : agent.connected ? 'text-primary' : 'text-muted-foreground';
  return (
    <View style={{ minHeight: agent.scene ? SCENE_HEIGHT : undefined }} className="justify-end">
      {agent.scene ? (
        <AgentSceneBackdrop id={agent.scene.id} height={SCENE_HEIGHT} />
      ) : (
        <Aurora id="agent-aurora" style={{ bottom: undefined, height: 200 }} />
      )}
      <View className="flex-row items-end gap-3 px-4 pb-2 pt-6">
        <View className="h-16 w-16 items-center justify-center rounded-2xl border border-primary/25 bg-background/80">
          <AgentMark agent={agent} size={44} />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text selectable numberOfLines={1} style={agentTone(agent)} className="text-2xl font-semibold text-foreground">
            {agent.app.identifier}
          </Text>
          {agent.name && agent.name !== agent.app.identifier ? (
            <Text selectable numberOfLines={1} className="text-sm text-muted-foreground">
              {agent.name}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row flex-wrap items-center gap-2 px-4 pb-2">
        <Text className={`text-sm font-medium ${tone}`}>{agentPresence(agent)}</Text>
        {agent.pinned ? <Badge>Pinned</Badge> : null}
        {agent.supervisor ? <Badge>Supervised by {agent.supervisor}</Badge> : null}
        {/* As orkestrator flags it: the server holds it active without a live connection, or the reverse. */}
        {agent.active !== agent.connected && !agent.blocked ? <Badge>Mismatch</Badge> : null}
      </View>
    </View>
  );
}

/** Its panels: the bloks it offers for the PANEL context, each opening as a page. */
function AgentPanels({ agentId }: { agentId: string }) {
  const { data } = useListMaterializedBloksQuery({
    variables: { filters: { agent: agentId, contexts: [ComponentContext.Panel] }, pagination: { limit: 20 } },
    fetchPolicy: 'cache-and-network',
  });
  const panels = data?.materializedBloks ?? [];
  if (!panels.length) return null;
  return (
    <Section title={`Panels · ${panels.length}`}>
      <View className="overflow-hidden rounded-xl border border-border">
        {panels.map((blok) => (
          <MaterializedBlokRow key={blok.id} blok={blok} />
        ))}
      </View>
    </Section>
  );
}

/** Where it stands: the spaces someone placed it in, each opening its room. */
function PlacedIn({ agent }: { agent: DetailAgentFragment }) {
  const colors = useThemeColors();
  if (!agent.placements.length) return null;
  return (
    <Section title="Placed in">
      <View className="overflow-hidden rounded-xl border border-border bg-card">
        {agent.placements.map((placement, index) => (
          <Pressable
            key={placement.id}
            onPress={() => showDetail(`/spaces/${placement.space.id}`)}
            className={`flex-row items-center gap-3 px-4 py-3 active:bg-muted ${index > 0 ? 'border-t border-border' : ''}`}
          >
            <Box size={16} color={colors.primary} />
            <Text numberOfLines={1} className="flex-1 text-sm text-foreground">
              {placement.space.name}
            </Text>
            <ChevronRight size={16} color={colors.mutedForeground} />
          </Pressable>
        ))}
      </View>
    </Section>
  );
}

/** Pin or unpin it, make it reconnect, stop what it is running. */
function AgentActions({ agent }: { agent: DetailAgentFragment }) {
  const dialog = useAlertDialog();
  const calls = useTaskCalls();
  const [pin, pinning] = usePinAgentMutation();
  const [bounce, bouncing] = useBounceAgentMutation();
  const running = useListTasksQuery({
    variables: { filter: { agent: agent.id, isDone: false }, pagination: { limit: 50, offset: 0 } },
    fetchPolicy: 'cache-and-network',
  });
  const live = running.data?.tasks ?? [];

  const togglePin = () =>
    pin({ variables: { input: { id: agent.id, pin: !agent.pinned } } }).catch((error: Error) =>
      toast.error(`Could not ${agent.pinned ? 'unpin' : 'pin'} it: ${error.message}`),
    );
  const reconnect = () =>
    bounce({ variables: { input: { agent: agent.id } } })
      .then(() => toast.success('Asked it to reconnect'))
      .catch((error: Error) => toast.error(`Could not bounce it: ${error.message}`));
  const stopAll = () =>
    Promise.all(live.map((task) => calls.control('CANCEL', task.id))).catch((error: unknown) =>
      toast.error(callFailure(error, 'Not every task could be stopped')),
    );

  const actions: PageAction[] = [
    {
      key: 'pin',
      label: agent.pinned ? 'Unpin agent' : 'Pin agent',
      short: agent.pinned ? 'Unpin' : 'Pin',
      icon: agent.pinned ? PinOff : Pin,
      busy: pinning.loading,
      run: () => void togglePin(),
    },
  ];
  if (agent.connected)
    actions.push({
      key: 'bounce',
      label: 'Bounce',
      description: 'Ask it to reconnect',
      icon: RefreshCw,
      busy: bouncing.loading,
      run: () => void reconnect(),
    });
  if (live.length > 0)
    actions.push({
      key: 'stop',
      label: 'Stop tasks',
      short: 'Stop',
      icon: OctagonX,
      destructive: true,
      run: () =>
        dialog.show(
          `Stop ${live.length} task${live.length === 1 ? '' : 's'}?`,
          'The agent is asked to cancel everything it is running.',
          [
            { label: 'Keep running', variant: 'cancel' },
            { label: 'Stop tasks', variant: 'destructive', onPress: () => void stopAll() },
          ],
        ),
    });
  usePageContext({ kind: 'Agent', title: agent.name, actions });
  return null;
}

function Agent({ agent, refreshing, onRefresh }: { agent: DetailAgentFragment; refreshing: boolean; onRefresh: () => void }) {
  const colors = useThemeColors();
  const implementations = React.useMemo(
    () => [...agent.implementations].sort((a, b) => a.action.name.localeCompare(b.action.name)),
    [agent.implementations],
  );

  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <AgentHero agent={agent} />

        <View className="gap-6 px-4 pt-4">
          <AgentPanels agentId={agent.id} />

          <Section title={`Actions · ${implementations.length}`}>
            {implementations.length ? (
              <View className="overflow-hidden rounded-xl border border-border">
                {implementations.map((implementation) => (
                  <ImplementationRow key={implementation.id} implementation={implementation} connected={agent.connected} />
                ))}
              </View>
            ) : (
              <Text className="px-1 text-sm text-muted-foreground">This agent offers no actions.</Text>
            )}
          </Section>

          <RecentTasks filter={{ agent: agent.id }} />

          <PlacedIn agent={agent} />

          <Section title="Runs as">
            <Facts
              facts={[
                ['App', agent.app.identifier],
                ['Version', agent.release.version],
                ['Kind', agent.kind.toLowerCase()],
                ['Device', agent.device?.deviceId],
                ['Supervised by', agent.supervisor],
                ['Hardware', hardwareLine(agent.hardware)],
                ['Holds', holdsLine(agent)],
                ['Last seen', formatTaskTime(agent.lastSeen)],
                ['Installed', formatTaskTime(agent.installedAt)],
                ['Hash', agent.hash ? agent.hash.slice(0, 12) : null],
              ]}
            />
          </Section>
        </View>
        <DockSpacer extra={32} />
      </ScrollView>
      <AgentActions agent={agent} />
    </View>
  );
}

function AgentContent({ id }: { id: string }) {
  useAgentStream();
  const { data, loading, error, refetch } = useDetailAgentQuery({ variables: { id }, fetchPolicy: 'cache-and-network' });
  const [refreshing, setRefreshing] = React.useState(false);
  usePageTitle(data?.agent.name);

  if (!data?.agent) {
    if (loading) return <TasksLoadingState message="Loading agent…" />;
    return <Text className="p-4 text-sm text-destructive">{error?.message ?? 'This agent was not found.'}</Text>;
  }

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      // What was there stays.
    } finally {
      setRefreshing(false);
    }
  };

  return <Agent agent={data.agent} refreshing={refreshing} onRefresh={() => void onRefresh()} />;
}

/** One agent: whether it is there, what it offers and what it last did, over its own 3D view. Rekuest's agent page. */
export default function AgentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<TasksLoadingState message="Connecting…" />}>
        <Guard.Rekuest fallback={<RekuestUnavailable />}>
          <AgentContent key={id} id={id} />
        </Guard.Rekuest>
      </Guard.Lok>
    </View>
  );
}
