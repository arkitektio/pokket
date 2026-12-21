import { PickerSheet } from '@/components/bank/PickerSheet';
import { DatePicker } from '@/components/ports/fields/DateField';
import { ChoiceSheet } from '@/components/ports/fields/ChoiceField';
import { type EntityParameterFragment, ParameterType, useUpdateEntityMutation } from '@/lib/mikro/api/graphql';
import { attributePatch, dateOf, dayOf, mergeAttributes, parseRaw, rawOf } from '@/lib/mikro/entityValues';
import { humanize } from '@/lib/mikro/format';
import { numericKeyboard } from '@/lib/numericKeyboard';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { TextInput } from 'react-native';
import { toast } from 'sonner-native';

/** What a save needs of an entity: what it holds now, and what is kept from you. */
export type EditableEntity = { id: string; name: string; attributes: unknown; withheldAttributes: readonly string[] };

export const specLabel = (spec: EntityParameterFragment) => `${spec.label || humanize(spec.key)}${spec.unit ? ` (${spec.unit})` : ''}`;

/**
 * Save a rename or some attributes: only what changed is sent, and the cache
 * shows it at once (the row, the entity's page) until the server answers.
 * A refusal puts it back and says why.
 */
export function useEntityUpdate({ refetch }: { refetch?: string[] } = {}) {
  const [update, { loading }] = useUpdateEntityMutation({ refetchQueries: refetch });
  const save = React.useCallback(
    async (entity: EditableEntity, values: Record<string, unknown>, name?: string): Promise<boolean> => {
      const patch = attributePatch(entity.attributes, values, entity.withheldAttributes);
      const rename = name !== undefined && name.trim() && name.trim() !== entity.name ? name.trim() : undefined;
      if (!Object.keys(patch).length && !rename) return true;
      try {
        await update({
          variables: { input: { id: entity.id, ...(Object.keys(patch).length ? { attributes: patch } : {}), ...(rename ? { name: rename } : {}) } },
          optimisticResponse: {
            updateEntity: {
              __typename: 'Entity',
              id: entity.id,
              name: rename ?? entity.name,
              attributes: mergeAttributes(entity.attributes, patch),
              withheldAttributes: [...entity.withheldAttributes],
            },
          },
        });
        return true;
      } catch (e) {
        toast.error(`Couldn't save ${entity.name}`, { description: e instanceof Error ? e.message : String(e) });
        return false;
      }
    },
    [update],
  );
  return { save, saving: loading };
}

/** A value typed in the cell itself: the keyboard opens on it; Done, leaving, or tapping another cell saves. */
export function CellInput({
  spec,
  value,
  width,
  onDone,
}: {
  spec: EntityParameterFragment;
  value: unknown;
  width: number;
  /** The typed value (null for a blank), or `undefined` when nothing should be saved. */
  onDone: (value: unknown) => void;
}) {
  const colors = useThemeColors();
  const [initial] = React.useState(() => String(rawOf(spec, value) ?? ''));
  const [text, setText] = React.useState(initial);
  // What the unmount below reads: a tap on another cell takes this one away without a blur.
  const latest = React.useRef({ text, initial, spec, onDone, finished: false });
  React.useEffect(() => {
    latest.current = { ...latest.current, text, spec, onDone };
  });
  const finish = React.useCallback(() => {
    const now = latest.current;
    if (now.finished) return;
    now.finished = true;
    // Left as it was: nothing to save, not even its own value in another spelling.
    if (now.text === now.initial) {
      now.onDone(undefined);
      return;
    }
    try {
      now.onDone(parseRaw(now.spec, now.text));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      now.onDone(undefined);
    }
  }, []);
  React.useEffect(() => finish, [finish]);
  const numeric = spec.type === ParameterType.Int || spec.type === ParameterType.Float;
  return (
    <TextInput
      autoFocus
      value={text}
      onChangeText={(next) => {
        latest.current.text = next;
        setText(next);
      }}
      onSubmitEditing={finish}
      onBlur={finish}
      selectTextOnFocus
      returnKeyType="done"
      keyboardType={numeric ? numericKeyboard({ whole: spec.type === ParameterType.Int, min: spec.min }) : 'default'}
      accessibilityLabel={specLabel(spec)}
      style={{ width: width - 8, color: colors.foreground, borderColor: colors.primary }}
      className="mx-1 h-9 rounded-lg border-2 bg-background px-2 text-[13px] tabular-nums"
    />
  );
}

/**
 * A flag, a choice or a day, picked from a sheet. `onDone` gets the new
 * value (null clears it); closing the sheet changes nothing.
 */
export function ValueSheet({
  spec,
  value,
  visible,
  onDone,
  onClose,
}: {
  spec: EntityParameterFragment | null;
  value: unknown;
  visible: boolean;
  onDone: (value: unknown) => void;
  onClose: () => void;
}) {
  if (spec?.type === ParameterType.Date) {
    return (
      <PickerSheet visible={visible} title={specLabel(spec)} onClose={onClose}>
        <DatePicker initial={dateOf(value)} clearable={value != null} time={false} onDone={(date) => onDone(date ? dayOf(date) : null)} />
      </PickerSheet>
    );
  }
  const choices =
    spec?.type === ParameterType.Bool
      ? [
          { value: true, label: 'Yes' },
          { value: false, label: 'No' },
        ]
      : (spec?.choices ?? []).map((choice) => ({ value: choice.value, label: choice.label?.trim() || choice.value }));
  return (
    <ChoiceSheet
      visible={visible}
      title={spec ? specLabel(spec) : ''}
      choices={choices}
      isSelected={(choice) => choice.value === value}
      onPick={(choice) => onDone(choice.value)}
      clearable={value != null}
      onClear={() => onDone(null)}
      onClose={onClose}
    />
  );
}

/** Whether a cell is set from a sheet rather than typed in place. */
export const pickedInSheet = (spec: EntityParameterFragment) =>
  spec.type === ParameterType.Bool || spec.type === ParameterType.Choice || spec.type === ParameterType.Date;
