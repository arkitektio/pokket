import type { PortBinding } from '@/components/ports/context';
import { PortForm } from '@/components/ports/PortForm';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { portLabel } from '@/lib/ports/presentation';
import { blockingPorts } from '@/lib/ports/supported';
import type { FormPort, PortGroup } from '@/lib/ports/types';
import { usePortForm } from '@/lib/ports/usePortForm';
import { useDockAction } from '@/lib/dock';
import { Play } from 'lucide-react-native';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { FormProvider } from 'react-hook-form';
import { ActivityIndicator, View } from 'react-native';

const StartRunContext = React.createContext<(() => void) | null>(null);

/** Submits the form around it, as its own button does: what an assign blok's `assign.start()` calls. */
export const useStartRun = () => React.useContext(StartRunContext);

/**
 * An action's arguments and the button that sends them: the body of
 * orkestrator's `ActionAssignForm`. `start` is what the form begins with, in
 * rekuest's wire format; `onSubmit` gets the arguments back the same way,
 * validated.
 */
export function ActionForm({
  ports,
  groups,
  start,
  hidden,
  submitLabel,
  busy,
  error,
  icon,
  children,
  docked,
  bound,
  placed,
  header,
  ownStart = true,
  onSubmit,
}: {
  ports: readonly FormPort[];
  groups?: readonly (PortGroup | null | undefined)[] | null;
  start: Record<string, unknown>;
  hidden?: readonly string[];
  submitLabel: string;
  busy?: boolean;
  /** Why the last submit was refused. */
  error?: string | null;
  icon?: React.ReactNode;
  /** Between the arguments and the button: e.g. which agent runs it. Inside the form, so it may watch its values. */
  children?: React.ReactNode;
  /** Its button in the dock, under this label (the page's one action), instead of under the form. Only for a form that is a page. */
  docked?: string;
  /** The implementation it runs on, and its agent, for fields that read their state. */
  bound?: PortBinding;
  /** Ports `header` draws itself (an assign blok's `<args />`). */
  placed?: ReadonlySet<string>;
  /** Drawn first, inside the form: an assign blok. It may start the run through `useStartRun`. */
  header?: React.ReactNode;
  /** Whether the form shows its own start (button or dock action); not when `header` starts the run itself. */
  ownStart?: boolean;
  onSubmit: (args: Record<string, unknown>) => void | Promise<void>;
}) {
  const colors = useThemeColors();
  const state = usePortForm(ports, start);
  // Ports pokket cannot edit never change in the form, so what they start with decides.
  const blocking = React.useMemo(() => blockingPorts(ports, start), [ports, start]);
  const invalid = state.form.formState.submitCount > 0 && !state.form.formState.isValid;
  const send = () => void state.submit(onSubmit)();
  useDockAction(docked && ownStart ? { label: docked, icon: Play, busy, disabled: blocking.length > 0, run: send } : null);

  return (
    <FormProvider {...state.form}>
      <View className="gap-3">
        <StartRunContext.Provider value={send}>
          <PortForm state={state} ports={ports} groups={groups} hidden={hidden} bound={bound} placed={placed} header={header} />
        </StartRunContext.Provider>
        {children}
        {blocking.length ? (
          <Text className="text-sm text-destructive">
            This needs {blocking.map(portLabel).join(', ')}, which this app cannot set yet. Run it once from the desktop app and it
            reuses what you chose there.
          </Text>
        ) : null}
        {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
        {invalid && !error ? <Text className="text-sm text-destructive">Some fields above need a look.</Text> : null}
        {docked || !ownStart ? null : (
          <Button disabled={busy || blocking.length > 0} onPress={send} className="flex-row gap-2">
            {busy ? <ActivityIndicator color={colors.primaryForeground} /> : icon}
            <Text>{submitLabel}</Text>
          </Button>
        )}
      </View>
    </FormProvider>
  );
}
