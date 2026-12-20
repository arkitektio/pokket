import { StructurePickerControl, type PickerRequest } from '@/components/structures/StructurePickerControl';
import { PortKind } from '@/lib/ports/kinds';
import { portLabel, portPlaceholder } from '@/lib/ports/presentation';
import {
  choiceKey,
  choicesSignature,
  filterChoices,
  pathSegments,
  readPath,
  stateChoiceOptions,
  type StateChoiceOption,
} from '@/lib/ports/stateChoices';
import { recursiveExtract, recursiveSet } from '@/lib/ports/values';
import { useAgentLiveState } from '@/lib/rekuest/blok/useAgentLiveState';
import type { StructureOption } from '@/lib/structures/options';
import * as React from 'react';
import { usePortBinding, usePortField } from '../context';
import type { FieldProps } from './Scalars';
import { Notice } from './Notice';

/** The ports whose value is an object: without a `VALUE` accessor they get the whole state entry. */
const OBJECT_KINDS: readonly string[] = [PortKind.Model, PortKind.Dict, PortKind.List, PortKind.MemoryStructure];

type Choices = { status: 'waiting' } | { status: 'invalid'; reason: string } | { status: 'ready'; options: StateChoiceOption[] };

/**
 * A choice among the entries of a list in the agent's live state (a stage's
 * saved positions, the loaded objectives), after orkestrator's
 * `StateChoiceWidget`. The agent is the one the form runs on; the list
 * follows its state as it changes.
 *
 * The form holds the entry's own value (a number stays a number, an object
 * port gets the object in the form's shape); choices are told apart by
 * `choiceKey`.
 */
export function StateChoiceField({ port, path, widget }: FieldProps) {
  const { agent } = usePortBinding();
  const { value, onChange } = usePortField(path);
  const statePath: string | undefined = widget?.statePath ?? undefined;
  const segments = React.useMemo(() => pathSegments(statePath), [statePath]);
  // The first segment names the agent's state, the rest walks into it.
  const stateKey = segments[0];
  const { value: live } = useAgentLiveState({ agentID: agent, stateInterface: stateKey });
  const wholeEntry = OBJECT_KINDS.includes(port.kind);

  const choices = React.useMemo<Choices>(() => {
    if (live == null) return { status: 'waiting' };
    const list = readPath(live, segments.slice(1));
    if (!Array.isArray(list)) {
      const found = list === undefined || list === null ? 'nothing (a key along the path is missing)' : `a ${typeof list}`;
      return { status: 'invalid', reason: `The state path "${statePath}" should lead to a list of choices, but leads to ${found}.` };
    }
    return { status: 'ready', options: stateChoiceOptions(list, widget?.stateAccessors, wholeEntry) };
  }, [live, segments, statePath, widget?.stateAccessors, wholeEntry]);

  // Asked again only when the choices themselves change: a state patches far more often than its list does.
  const signature = choices.status === 'ready' ? `ready:${choicesSignature(choices.options)}` : choices.status;
  const choicesRef = React.useRef(choices);
  React.useEffect(() => {
    choicesRef.current = choices;
  });

  const load = React.useCallback(
    async (request: PickerRequest): Promise<StructureOption[]> => {
      const current = choicesRef.current;
      const known = current.status === 'ready' ? current.options : [];
      if (request.ids) {
        return request.ids.map((key) => {
          const option = known.find((candidate) => candidate.key === key);
          if (option) return { value: option.key, label: option.label, description: option.description };
          const shown = key.startsWith('{') || key.startsWith('[') ? 'The chosen value' : key;
          return { value: key, label: current.status === 'waiting' ? shown : `${shown} (not in the state any more)` };
        });
      }
      if (current.status === 'invalid') throw new Error(current.reason);
      return filterChoices(known, request.search).map((option) => ({ value: option.key, label: option.label, description: option.description }));
    },
    // Rebuilt when the choices change, so an open sheet lists the new ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );

  if (!stateKey) return <Notice>This choice names no state to read.</Notice>;
  if (widget?.dependency) return <Notice>This reads the state of an agent chosen elsewhere: set it from the desktop app.</Notice>;
  if (!agent) return <Notice>Pick which agent runs this first: the choices are in its state.</Notice>;

  const chosen = value === undefined || value === null ? undefined : choiceKey(typeof value === 'object' ? recursiveExtract(value, port) : value);

  return (
    <StructurePickerControl
      value={chosen}
      onChange={(key) => {
        if (key === undefined) return onChange(null);
        const current = choicesRef.current;
        const option = current.status === 'ready' ? current.options.find((candidate) => candidate.key === key) : undefined;
        onChange(option ? recursiveSet(option.value, port) : key);
      }}
      noun={portLabel(port).toLowerCase()}
      load={load}
      paged={false}
      placeholder={choices.status === 'waiting' ? "Waiting for the agent's state…" : portPlaceholder(port, widget) || undefined}
    />
  );
}
