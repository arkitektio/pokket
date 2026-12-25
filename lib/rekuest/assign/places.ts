import {awaitsPick, pickLimits, toPins, withPin, type ResolvedDependencyInput} from '@arkitektio/bsx/ports/dependencies/tree';
import type {ProvidingImplementationFragment, RunDependencyFragment} from '../api/graphql';

/**
 * Who a workflow works with: each of its dependencies is an app, a thing or a
 * person. Some may be left to rekuest, the others somebody picks before it
 * runs. Orkestrator's "Runs with"; pinned here for the workflow itself only,
 * not for what the picked ones need in turn.
 */

export type Pin = ResolvedDependencyInput;

/** Before anybody picked: rekuest may choose wherever the workflow lets it. */
export const startingPins = (dependencies: readonly RunDependencyFragment[]): Pin[] =>
  dependencies.filter(({autoResolvable}) => autoResolvable).map(({key}) => ({key, autoResolve: true, mappedAgents: []}));

/** Pick this one, or let go of it where it is picked: one takes the place of another where only one fits. */
export const togglePick = (pins: readonly Pin[], dependency: RunDependencyFragment, agent: string): Pin[] => {
  const picked = pins.find(({key}) => key === dependency.key)?.mappedAgents ?? [];
  const rest = picked.filter((one) => one.agent !== agent);
  const {max} = pickLimits(dependency);
  const next = rest.length < picked.length ? rest : max === 1 ? [{key: dependency.key, agent}] : picked.length < max ? [...picked, {key: dependency.key, agent}] : picked;
  return withPin(pins, dependency.key, next.length > 0 ? {key: dependency.key, autoResolve: false, mappedAgents: next} : automatic(dependency));
};

/** Nobody in particular: rekuest chooses, or nobody does where it may not. */
export const automatic = ({key, autoResolvable}: RunDependencyFragment): Pin | undefined =>
  autoResolvable ? {key, autoResolve: true, mappedAgents: []} : undefined;

/** The first place that still waits for somebody, as a sentence. */
export const unfilled = (dependencies: readonly RunDependencyFragment[], pins: readonly Pin[]): string | null => {
  const pinOf = ({key}: RunDependencyFragment) => pins.find((pin) => pin.key === key);
  const open = dependencies.find((dependency) => awaitsPick(dependency, pinOf(dependency)));
  if (open) return `Pick ${open.thing ? 'which thing is' : 'who is'} “${open.key}” first.`;
  const few = dependencies.find((dependency) => {
    const picked = pinOf(dependency)?.mappedAgents.length ?? 0;
    return picked > 0 && picked < pickLimits(dependency).min;
  });
  return few ? `“${few.key}” needs at least ${pickLimits(few).min}.` : null;
};

/** The pins as an assign takes them; nothing for a run that works with nobody. */
export const pinsSent = (dependencies: readonly RunDependencyFragment[], pins: readonly Pin[]): Pin[] | undefined => {
  const mine = toPins(pins.filter(({key}) => dependencies.some((one) => one.key === key)));
  return mine.length > 0 ? mine : undefined;
};

/**
 * Which implementation a run has to name although nobody chose one. Rekuest
 * may choose freely, except that an action with a state of its own runs where
 * that state is, and who fills a place is picked for one implementation:
 * then it is the first that can run now.
 */
export const mustName = <T extends Pick<ProvidingImplementationFragment, 'id' | 'dependencies'> & {agent: {active: boolean}}>(
  implementations: readonly T[],
  stateful: boolean,
): T | undefined => {
  const live = implementations.filter(({agent}) => agent.active);
  const asks = (one: T) => one.dependencies.some((dependency) => awaitsPick(dependency, undefined));
  if (stateful) return live.length === 1 ? live[0] : undefined;
  return live.length > 0 && live.every(asks) ? live[0] : undefined;
};
