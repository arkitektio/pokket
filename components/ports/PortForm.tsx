import { Text } from '@/components/ui/text';
import type { FormPort } from '@/lib/ports/types';
import type { PortForm as PortFormState } from '@/lib/ports/usePortForm';
import * as React from 'react';
import { FormProvider } from 'react-hook-form';
import { MountedProvider, type PortBinding, PortBindingProvider } from './context';
import { HiddenPortField, PortField } from './PortField';

/**
 * An action's arguments as a form: orkestrator's `ArgsContainer`. Its
 * `hidden` ports (already filled in: the object a run was started
 * on, a chat's message) take no room but stay in the form.
 */
export function PortForm({
  state,
  ports,
  hidden,
  bound,
  placed,
  header,
}: {
  state: PortFormState;
  ports: readonly FormPort[];
  hidden?: readonly string[];
  /** The implementation the form runs on, and its agent, when known. */
  bound?: PortBinding;
  /** Ports something else draws inside the form (an assign blok's `<args />`): left out here. */
  placed?: ReadonlySet<string>;
  /** Drawn first, inside the form: what places `placed`. */
  header?: React.ReactNode;
}) {
  const binding = React.useMemo(() => ({ agent: bound?.agent, implementation: bound?.implementation }), [bound?.agent, bound?.implementation]);
  const isGiven = (port: FormPort) => !!hidden?.includes(port.key);
  const isHidden = (port: FormPort) => isGiven(port) || !!placed?.has(port.key);
  const visible = ports.filter((port) => !isHidden(port));

  return (
    <FormProvider {...state.form}>
      <PortBindingProvider value={binding}>
        <MountedProvider value={state.mounted}>
          {ports.filter(isGiven).map((port) => (
            <HiddenPortField key={port.key} path={[port.key]} />
          ))}
          {header}
          {visible.length === 0 && !header ? <Text className="py-2 text-sm text-muted-foreground">Nothing to set.</Text> : null}
          {visible.map((port) => (
            <PortField key={port.key} port={port} path={[port.key]} />
          ))}
        </MountedProvider>
      </PortBindingProvider>
    </FormProvider>
  );
}
