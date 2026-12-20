import { useStartRun } from '@/components/actions/ActionForm';
import { BlokRunHostProvider, type BlokArgsOptions, type BlokRunHost } from '@/components/blok/catalog/run/host';
import { MaterializedBlokRenderer } from '@/components/blok/MaterializedBlokRenderer';
import { PortField } from '@/components/ports/PortField';
import type { FormPort } from '@/lib/ports/types';
import { submittedDataToRekuestFormat } from '@/lib/ports/values';
import type { ActionBlokFragment } from '@/lib/rekuest/api/graphql';
import { argsShown, argsSingled } from '@/lib/rekuest/run/assignBloks';
import { agentMappingsOf, type RunBoundAgent } from '@/lib/rekuest/run/binding';
import * as React from 'react';
import { useWatch } from 'react-hook-form';
import { View } from 'react-native';

const NO_AGENTS: readonly { id: string; name: string }[] = [];

/**
 * An action's own interface for starting a run (an assign blok; orkestrator's
 * `AssignBloks`), drawn inside the form: it reads the arguments being filled
 * in as `args`, places them with `<args />` and `<arg key />` (each drawn as
 * the port's own field, so the form validates and sends them as usual), and
 * starts the run with `assign.start()`, as the form's own button does.
 *
 * `self` is the agent the run would go to, when it is known; pokket's runs
 * pin no dependencies, so `deps` holds nothing more.
 */
export function AssignBlok({
  actionBlok,
  ports,
  given,
  self,
}: {
  actionBlok: ActionBlokFragment;
  ports: readonly FormPort[];
  /** The arguments the caller gave: not drawn, locked. */
  given: readonly string[];
  self: RunBoundAgent | null;
}) {
  const start = useStartRun();
  const values = useWatch() as Record<string, unknown> | undefined;
  const args = React.useMemo(() => {
    try {
      return submittedDataToRekuestFormat(values ?? {}, ports as FormPort[]) as Record<string, unknown>;
    } catch {
      return {};
    }
  }, [values, ports]);

  const keys = React.useMemo(() => ports.map((port) => port.key).filter((key) => !given.includes(key)), [ports, given]);
  const singled = React.useMemo(() => argsSingled(actionBlok.blok.componentTree), [actionBlok.blok.componentTree]);
  const byKey = React.useMemo(() => new Map(ports.map((port) => [port.key, port])), [ports]);

  const host = React.useMemo<BlokRunHost>(() => {
    const field = (key: string) => {
      const port = byKey.get(key);
      return port && keys.includes(key) ? <PortField key={key} port={port} path={[key]} /> : null;
    };
    return {
      agentsFor: () => NO_AGENTS,
      renderAsk: () => null,
      renderArg: field,
      renderArgs: (options?: BlokArgsOptions) => <View>{argsShown(keys, singled, options).map(field)}</View>,
    };
  }, [byKey, keys, singled]);

  const materializedBlok = React.useMemo(
    () => ({
      // Its kept locals are its own, never those of a materialization with the same number.
      id: `action-blok:${actionBlok.id}`,
      blok: {
        componentTree: actionBlok.blok.componentTree,
        vocab: actionBlok.blok.vocab,
        resolvedLocals: actionBlok.blok.resolvedLocals,
        demo: actionBlok.blok.demo,
        queries: actionBlok.blok.queries,
        subscriptions: actionBlok.blok.subscriptions,
      },
      revision: null,
      agentMappings: agentMappingsOf([], self),
      unboundDependencies: [],
    }),
    [actionBlok, self],
  );

  return (
    <BlokRunHostProvider value={host}>
      <MaterializedBlokRenderer materializedBlok={materializedBlok} args={args} liveArgs onStart={start ?? undefined} />
    </BlokRunHostProvider>
  );
}
