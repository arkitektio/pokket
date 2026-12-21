import { MikroLoadingState } from '@/components/mikro/states';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Guard } from '@/lib/app/App';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Zap } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

export function ElektroUnavailable() {
  const colors = useThemeColors();
  return (
    <Card className="m-4 border-border bg-card">
      <CardContent className="items-center py-8">
        <View className="mb-3 rounded-full bg-primary/10 p-4">
          <Zap size={24} color={colors.primary} />
        </View>
        <Text className="text-center text-lg font-semibold text-card-foreground">Elektro unavailable</Text>
        <Text className="mt-2 text-center text-sm text-muted-foreground">This organization is not connected to Elektro.</Text>
      </CardContent>
    </Card>
  );
}

/** The frame every elektro page stands in: signed in, and with an elektro to ask. */
export function ElektroScreen({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-background">
      <Guard.Lok connectingFallback={<MikroLoadingState message="Connecting…" />}>
        <Guard.Elektro fallback={<ElektroUnavailable />}>{children}</Guard.Elektro>
      </Guard.Lok>
    </View>
  );
}
