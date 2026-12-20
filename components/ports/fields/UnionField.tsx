import { Text } from '@/components/ui/text';
import { notEmpty } from '@/lib/ports/kinds';
import { portLabel } from '@/lib/ports/presentation';
import type { FormPort } from '@/lib/ports/types';
import { portToLabel, recursiveSet } from '@/lib/ports/values';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { useFormContext } from 'react-hook-form';
import { usePortField } from '../context';

type Field = React.ComponentType<{ port: FormPort; path: string[] }>;

/**
 * One of several kinds, after bsx's `UnionWidget`: the variant picked as a
 * segment, then that variant's own field. The form holds
 * `{ __use: "<index>", __value }`, which the form unwraps when it is sent.
 */
export function UnionField({ port, path, Field }: { port: FormPort; path: string[]; Field: Field }) {
  const { name, value, onChange } = usePortField(path);
  const { trigger } = useFormContext();
  const variants = React.useMemo(() => (port.children?.filter(notEmpty) ?? []) as FormPort[], [port.children]);
  const use = (value as { __use?: string } | null | undefined)?.__use;
  const index = use != null ? Number(use) : -1;
  const chosen = index >= 0 ? variants[index] : undefined;

  const choose = (next: number) => {
    if (next === index) return;
    const variant = variants[next];
    onChange({ __use: String(next), __value: recursiveSet(variant?.default ?? null, variant) });
    // What is valid changed with the variant: say so right away.
    void trigger(name);
  };

  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap gap-1.5 rounded-xl bg-muted p-1">
        {variants.map((variant, i) => (
          <Pressable
            key={i}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === index }}
            onPress={() => choose(i)}
            className={cn('flex-grow items-center rounded-lg px-3 py-1.5', i === index && 'bg-background')}
          >
            <Text className={cn('text-sm', i === index ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              {variant.label || portToLabel(variant)}
            </Text>
          </Pressable>
        ))}
      </View>
      {chosen ? (
        <View className="border-l-2 border-border pl-3">
          <Field key={index} port={{ ...chosen, key: '__value', label: chosen.label || portLabel(chosen) }} path={[...path, '__value']} />
        </View>
      ) : (
        <Text className="text-xs text-muted-foreground">Pick which kind to give.</Text>
      )}
    </View>
  );
}
