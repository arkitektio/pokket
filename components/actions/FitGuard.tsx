import type { FormPort } from '@/lib/ports/types';
import { DescribeDocument, type DescribeQuery, type DescribeQueryVariables } from '@/lib/mikro/api/graphql';
import type { ProvidingImplementationFragment } from '@/lib/rekuest/api/graphql';
import { fitDecision, fitsImplementation, type FitFormula } from '@/lib/rekuest/fits';
import { useArkitektStore } from '@/lib/arkitekt/hooks';
import { ApolloClient } from '@apollo/client';
import * as React from 'react';
import { useWatch } from 'react-hook-form';

export type FitDecision = { pin?: string; refused?: FitFormula };

/** A picked structure's id: the form holds `{ __identifier, object }`, or the id. */
const pickedId = (value: unknown): string | undefined => {
  const id = value !== null && typeof value === 'object' ? (value as { object?: unknown }).object : value;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : undefined;
};

/**
 * What the objects picked for `ports` say of themselves, by port: asked of
 * the service that owns each (by its identifier, `@mikro/…` of mikro), where
 * that service can describe. Unknown objects say nothing.
 */
const usePickedDescriptors = (keys: readonly string[], ports: readonly FormPort[], args: Record<string, unknown>) => {
  const services = useArkitektStore((state) => state.connection?.serviceMap);
  const [descriptors, setDescriptors] = React.useState<Record<string, Record<string, unknown>>>({});
  const picks = keys.flatMap((key) => {
    const identifier = ports.find((port) => port.key === key)?.identifier;
    const id = pickedId(args[key]);
    return identifier && id ? [{ key, identifier, id }] : [];
  });
  const picksKey = JSON.stringify(picks);

  React.useEffect(() => {
    let live = true;
    const wanted = JSON.parse(picksKey) as typeof picks;
    void Promise.all(
      wanted.map(async ({ key, identifier, id }) => {
        const client = services?.[identifier.slice(1).split('/')[0]]?.client;
        if (!(client instanceof ApolloClient)) return [key, {}] as const;
        const described = await client
          .query<DescribeQuery, DescribeQueryVariables>({ query: DescribeDocument, variables: { identifier, id } })
          .then((result) => result.data?.describe ?? [], () => []);
        return [key, Object.fromEntries(described.map((entry) => [entry.key, entry.value]))] as const;
      }),
    ).then((entries) => live && setDescriptors(Object.fromEntries(entries)));
    return () => {
      live = false;
    };
  }, [services, picksKey]);

  return descriptors;
};

/**
 * Picks an agent that can take what is picked (orkestrator's `FitsGuard`):
 * the server would hand the run to the first free one, which may be too
 * small for it. Only live implementations count, and only when one of them
 * states a limit. A leaf, so watching the form rerenders nothing else.
 */
export function FitGuard({
  ports,
  implementations,
  onDecision,
}: {
  ports: readonly FormPort[];
  implementations: readonly ProvidingImplementationFragment[] | undefined;
  onDecision: (decision: FitDecision) => void;
}) {
  const args = (useWatch() ?? {}) as Record<string, unknown>;
  const live = React.useMemo(() => (implementations ?? []).filter((implementation) => implementation.agent.active !== false), [implementations]);
  const limited = live.some((implementation) => (implementation.fits ?? []).length > 0) ? live : [];
  const keys = React.useMemo(() => [...new Set(limited.flatMap((implementation) => (implementation.fits ?? []).map((fit) => fit.port)))], [limited]);
  const descriptors = usePickedDescriptors(keys, ports, args);

  const decision = fitDecision(
    limited.map((implementation) => ({
      id: implementation.id,
      ...fitsImplementation({ fits: implementation.fits, agent: { hardware: implementation.agent.hardware } }, descriptors),
    })),
  );
  const decisionKey = JSON.stringify([decision.pin ?? null, decision.refused?.source ?? decision.refused?.port ?? null]);

  React.useEffect(() => {
    onDecision(decision);
    // `decisionKey` is the decision by value: every render builds a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decisionKey, onDecision]);

  return null;
}
