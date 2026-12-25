import { Text } from '@/components/ui/text';
import * as React from 'react';
import { View } from 'react-native';

export const Heading = ({ children, about }: { children: React.ReactNode; about?: string | null }) => (
  <Text className="pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
    {children}
    {about ? <Text className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground"> · {about}</Text> : null}
  </Text>
);

/** A name and what it was; `note` says how that is known, `why` why it was taken to be so. */
export const Row = ({ label, value, note, why }: { label: string; value: React.ReactNode; note?: string | null; why?: string | null }) => (
  <View className="flex-row gap-3">
    <Text className="w-28 text-xs text-muted-foreground">{label}</Text>
    <View className="flex-1">
      <Text className="text-xs text-foreground" selectable>
        {value}
        {note ? <Text className="text-xs text-muted-foreground"> · {note}</Text> : null}
      </Text>
      {why ? <Text className="text-[11px] italic text-muted-foreground">{why}</Text> : null}
    </View>
  </View>
);
