import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { FormPort } from '@/lib/ports/types';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Plus, X } from 'lucide-react-native';
import * as React from 'react';
import { useController, useFieldArray, useFormContext } from 'react-hook-form';
import { Pressable, TextInput, View } from 'react-native';
import { useMountedField } from '../context';
import { INPUT_CLASS } from '../PortRow';

type Field = React.ComponentType<{ port: FormPort; path: string[] }>;

/** An entry's key, typed in. */
function KeyInput({ name }: { name: string }) {
  const colors = useThemeColors();
  const { field } = useController({ name });
  return (
    <TextInput
      value={typeof field.value === 'string' ? field.value : ''}
      onChangeText={field.onChange}
      onBlur={field.onBlur}
      placeholder="Key"
      placeholderTextColor={colors.mutedForeground}
      autoCorrect={false}
      autoCapitalize="none"
      style={{ color: colors.foreground }}
      className={INPUT_CLASS}
    />
  );
}

/**
 * A dictionary, after bsx's `DictWidget`: a card per entry, its key typed in
 * and its value the child's own field. The form holds `[{ __key, __value }]`,
 * turned into an object when it is sent.
 */
export function DictField({ port, path, Field }: { port: FormPort; path: string[]; Field: Field }) {
  const colors = useThemeColors();
  const { control } = useFormContext();
  // The dictionary is on show even when empty: an empty required one must still be refused.
  const name = useMountedField(path);
  const { fields, append, remove } = useFieldArray({ control, name });
  const child = port.children?.[0] as FormPort | undefined;
  if (!child) return null;

  return (
    <View className="gap-2">
      {fields.map((field, index) => (
        <View key={field.id} className="gap-1 rounded-xl border border-border bg-card px-3 pb-1 pt-3">
          <View className="flex-row items-center gap-2">
            <View className="flex-1">
              <KeyInput name={`${name}.${index}.__key`} />
            </View>
            <Pressable hitSlop={8} onPress={() => remove(index)} accessibilityLabel={`Remove entry ${index + 1}`}>
              <X size={16} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <Field port={{ ...child, key: '__value', label: child.label || 'Value' }} path={[...path, String(index), '__value']} />
        </View>
      ))}
      <Button variant="outline" onPress={() => append({ __key: '', __value: child.default ?? null })} className="flex-row gap-2">
        <Plus size={16} color={colors.foreground} />
        <Text>Add entry</Text>
      </Button>
    </View>
  );
}
