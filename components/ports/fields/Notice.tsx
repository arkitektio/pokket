import { Text } from '@/components/ui/text';
import * as React from 'react';
import { View } from 'react-native';

/** Why a field cannot be filled in yet, where its control would be. */
export const Notice = ({ children }: { children: React.ReactNode }) => (
  <View className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-2.5">
    <Text className="text-xs text-muted-foreground">{children}</Text>
  </View>
);
