import * as React from 'react';
import {View} from 'react-native';
import {ComponentContext, type RunTaskFragment} from '@/lib/rekuest/api/graphql';
import {openAsks} from '@/lib/rekuest/run/taskRoot';
import {useRunOfTask, useRunSpace, useRunTask, useTaskActionBlok} from '@/lib/rekuest/run/useRun';
import {BlokTravelProvider, useBlokTravelMoment} from '@/lib/rekuest/travel/context';
import {type BlokTravel} from '@/lib/rekuest/travel/useBlokTravel';
import {TravelBar} from '../travel/TravelBar';
import {ActionBlokRenderer, RunAsk} from './ActionBlokRenderer';
import {TaskBlokList, useTaskBloks} from './TaskBloks';

/** What the run offers its page, for the dock: the history bar (when it drew bloks) and its space (for an action with a 3D blok). */
export type RunOffers = {history: boolean; space: string | null};

/**
 * What a task shows of itself as bloks, on its screen (orkestrator's task
 * panel): its open asks, answered (or dismissed) in place; the html blok its
 * action declared, drawn for this run; the bloks it showed (asks and
 * informs). Nothing for a task with none of these. The history toggle and
 * the way to its space are the page's (the dock): `onOffers` says which apply,
 * and `travel` is the page's, so its toggle moves the bar here.
 *
 * `follow` polls while it runs, for a task the task stream does not carry (a child).
 */
export const TaskRun = ({
  taskId,
  follow,
  travel,
  onOffers,
}: {
  taskId: string;
  follow?: boolean;
  travel: BlokTravel;
  onOffers?: (offers: RunOffers) => void;
}) => {
  const {task} = useRunTask(taskId, {follow});
  return (
    <BlokTravelProvider source={travel.source}>
      <TaskRunBloks taskId={taskId} task={task} travel={travel} onOffers={onOffers} />
    </BlokTravelProvider>
  );
};

/**
 * The bloks, at the moment the history bar stands on: the run reads as it was
 * then, and nothing is answered.
 */
const TaskRunBloks = ({
  taskId,
  task,
  travel,
  onOffers,
}: {
  taskId: string;
  task: RunTaskFragment | null;
  travel: BlokTravel;
  onOffers?: (offers: RunOffers) => void;
}) => {
  const panel = useTaskActionBlok(task, ComponentContext.Panel);
  const live = useBlokTravelMoment() === null;
  // An ask through a blok is answered on its hold card, not again in the list of bloks.
  const onCards = React.useMemo(
    () => new Set(live && task && !task.isDone ? openAsks(task).flatMap(ask => (ask.blok ? [ask.blok] : [])) : []),
    [live, task],
  );
  const bloks = useTaskBloks(taskId, task, onCards);
  const run = useRunOfTask(task);
  const names = React.useMemo(
    () => new Map(run ? [...(run.self ? [run.self] : []), ...run.binding.map(({agent}) => agent)].map(agent => [agent.id, agent.name] as const) : []),
    [run],
  );
  const drawn = !!task && (panel !== null || bloks.length > 0);
  const scene = useTaskActionBlok(task, ComponentContext.Scene);
  const space = useRunSpace(scene ? task : null);
  React.useEffect(() => {
    onOffers?.({history: drawn, space});
  }, [drawn, space, onOffers]);
  if (!task) return null;
  return (
    <View className="gap-3">
      {live ? <RunAsk task={task} /> : null}
      {drawn && travel.open ? <TravelBar travel={travel} names={names} className="rounded-xl border" /> : null}
      {panel ? (
        // The screen shows the run's asks above, as cards of their own.
        <ActionBlokRenderer actionBlok={panel.actionBlok} run={panel.run} showAsk={false} />
      ) : null}
      {bloks.length > 0 ? <TaskBlokList taskId={taskId} task={task} bloks={bloks} /> : null}
    </View>
  );
};
