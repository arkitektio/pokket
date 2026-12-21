import { ActionForm } from '@/components/actions/ActionForm';
import { FitGuard, type FitDecision } from '@/components/actions/FitGuard';
import { type ChosenImplementation, RunOnRow } from '@/components/actions/RunOnRow';
import { RunWhenRow } from '@/components/actions/RunWhenRow';
import { showDetail } from '@/lib/navigation';
import { prefill } from '@/lib/ports/prefill';
import type { FormPort } from '@/lib/ports/types';
import { notEmpty } from '@/lib/ports/kinds';
import { AssignBlok } from '@/components/actions/AssignBlok';
import { useActionAssignBloksQuery, useActionImplementationsQuery, type AssignActionFragment } from '@/lib/rekuest/api/graphql';
import { argsPlaced, blokStarts } from '@/lib/rekuest/run/assignBloks';
import { portLabel } from '@/lib/ports/presentation';
import { Text } from '@/components/ui/text';
import { objectArgs, type parseOn } from '@/lib/rekuest/assign/runOrAsk';
import { type AssignSchedule, useAssign } from '@/lib/rekuest/assign/useAssignAction';
import { isAhead, whenLabel, type RunWhen } from '@/lib/rekuest/assign/when';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { CalendarClock, Play } from 'lucide-react-native';
import * as React from 'react';

/**
 * The form that runs an action, once everything it starts from is known. What
 * it starts from, in order of say: the object the run was started on, the
 * task being run again, what this phone last ran it with, the action's last
 * run anywhere.
 *
 * With an `implementation` it runs there, on that agent (orkestrator's
 * `AssignForm target={{ implementation }}`); without, the viewer may pick one
 * or leave it to the server.
 */
export function AssignForm({
  action,
  on,
  taskArgs,
  remembered,
  onRemember,
  implementation,
  docked = false,
  schedule,
}: {
  action: AssignActionFragment;
  on: ReturnType<typeof parseOn>;
  taskArgs: unknown;
  remembered: Record<string, unknown> | null;
  onRemember: (args: Record<string, unknown>) => void;
  implementation?: ChosenImplementation;
  /** The form is the page: its Assign goes in the dock. */
  docked?: boolean;
  /** Planned on the calendar: it starts held back until then, for as long and reminding as picked there. */
  schedule?: AssignSchedule | null;
}) {
  const colors = useThemeColors();
  const ports = React.useMemo(() => action.args.filter(notEmpty) as FormPort[], [action.args]);
  const passed = React.useMemo(() => (on ? objectArgs(ports, on) : null), [ports, on]);
  const start = React.useMemo(
    () => prefill(ports, passed, taskArgs, remembered, action.latestTask?.args),
    [ports, passed, taskArgs, remembered, action.latestTask?.args],
  );
  const hidden = React.useMemo(() => Object.keys(passed ?? {}), [passed]);

  const [chosen, setChosen] = React.useState<ChosenImplementation | null>(null);
  const target = implementation ?? chosen;
  const [error, setError] = React.useState<string | null>(null);
  // A plan stays a plan: should its time pass while the form is filled, submitting says so instead of running it now.
  const [when, setWhen] = React.useState<RunWhen>(() => (schedule ? { kind: 'later', at: new Date(schedule.notBefore) } : { kind: 'now' }));
  // Which agents can take what is picked, when the run is left to the server to place.
  const { data: providing } = useActionImplementationsQuery({ variables: { hash: action.hash }, skip: !!target, fetchPolicy: 'cache-first' });
  const [fit, setFit] = React.useState<FitDecision>({});
  // The action's own interface for starting a run, if it has one; only a panel is drawn in a form.
  const { data: assignBloks } = useActionAssignBloksQuery({ variables: { id: action.id }, fetchPolicy: 'cache-and-network' });
  const assignBlok = React.useMemo(() => {
    const bloks = assignBloks?.action.assignBloks ?? [];
    return bloks.find((blok) => String(blok.context) === 'PANEL');
  }, [assignBloks]);
  const placed = React.useMemo(
    () =>
      assignBlok
        ? argsPlaced(
            assignBlok.blok.componentTree,
            ports.map((port) => port.key).filter((key) => !hidden.includes(key)),
          )
        : undefined,
    [assignBlok, ports, hidden],
  );
  const fitPort = fit.refused ? ports.find((port) => port.key === fit.refused?.port) : undefined;
  const refusedText = fit.refused
    ? `No agent that runs this can take this ${fitPort ? portLabel(fitPort).toLowerCase() : fit.refused.port}${fit.refused.source ? ` (${fit.refused.source})` : ''}.`
    : null;
  const pinned = !target && fit.pin ? providing?.implementations.find((implementation) => implementation.id === fit.pin) : undefined;
  const { run, assigning } = useAssign();

  const submit = async (args: Record<string, unknown>) => {
    setError(null);
    if (!target && refusedText) {
      setError(refusedText);
      return;
    }
    if (when.kind === 'later' && !isAhead(when.at, new Date())) {
      setError('That time has passed: pick a later one, or run it now.');
      return;
    }
    try {
      const task = await run(
        // Left to the server, the run would go to the first free agent: one that fits is named instead.
        { action: action.id, implementation: target?.id ?? pinned?.id },
        args,
        undefined,
        when.kind === 'later'
          ? {
              notBefore: when.at.toISOString(),
              durationSeconds: schedule?.durationSeconds,
              remindBeforeSeconds: schedule?.remindBeforeSeconds,
            }
          : undefined,
      );
      onRemember(args);
      // The task's page is live from its first event; that is where a run is followed.
      showDetail(`/tasks/${task.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ActionForm
      ports={ports}
      groups={action.portGroups}
      start={start}
      hidden={hidden}
      submitLabel={
        when.kind === 'later'
          ? `Plan for ${whenLabel(when.at, new Date())}`
          : target
            ? `Run on ${target.agent.name}`
            : 'Run'
      }
      icon={
        when.kind === 'later' ? (
          <CalendarClock size={16} color={colors.primaryForeground} />
        ) : (
          <Play size={16} color={colors.primaryForeground} />
        )
      }
      busy={assigning}
      error={error}
      onSubmit={submit}
      docked={docked ? (when.kind === 'later' ? 'Plan' : 'Assign') : undefined}
      bound={target ? { implementation: target.id, agent: target.agent.id } : undefined}
      placed={placed}
      ownStart={!(assignBlok && blokStarts(assignBlok.blok.componentTree))}
      header={
        assignBlok ? (
          <AssignBlok
            actionBlok={assignBlok}
            ports={ports}
            given={hidden}
            self={target?.agent.id ? { id: target.agent.id, name: target.agent.name } : null}
          />
        ) : undefined
      }
    >
      {implementation ? null : <RunOnRow hash={action.hash} chosen={chosen} onChange={setChosen} />}
      {target ? null : <FitGuard ports={ports} implementations={providing?.implementations} onDecision={setFit} />}
      {!target && refusedText ? <Text className="text-sm text-destructive">{refusedText}</Text> : null}
      {pinned ? <Text className="text-xs text-muted-foreground">Runs on {pinned.agent.name}: not every agent can take what is picked.</Text> : null}
      <RunWhenRow when={when} onChange={setWhen} />
    </ActionForm>
  );
}
