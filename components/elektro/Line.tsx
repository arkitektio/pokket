import { Text } from '@/components/ui/text';
import * as React from 'react';
import { View } from 'react-native';

/** One part of an object that has no page of its own (a layer, an ion, a parameter): a row that goes nowhere. */
export function Line({ title, detail, value }: { title: string; detail?: string | null; value?: string | null }) {
  return (
    <View className="flex-row items-center gap-3 border-b border-border bg-background px-4 py-3">
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className="text-base text-foreground">
          {title}
        </Text>
        {detail ? (
          <Text numberOfLines={2} className="text-xs text-muted-foreground">
            {detail}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text selectable numberOfLines={1} className="max-w-[45%] text-right text-sm text-card-foreground">
          {value}
        </Text>
      ) : null}
    </View>
  );
}
