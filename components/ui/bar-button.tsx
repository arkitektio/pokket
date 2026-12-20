import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import type { LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

/** One button of a page's bottom bar: what can be done to the thing the page shows. */
export function BarButton({
  label,
  icon: Icon,
  destructive,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  destructive?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const color = destructive ? colors.destructive : colors.foreground;
  return (
    <PressableScale
      haptic
      onPress={onPress}
      accessibilityRole="button"
      className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-muted"
    >
      <Icon size={16} color={color} />
      <Text style={{ color }} className="text-sm font-semibold">
        {label}
      </Text>
    </PressableScale>
  );
}

/** A page's bottom bar, under its scrolling content: at most three buttons. */
export function ActionBar({ children }: { children: React.ReactNode[] }) {
  return <View className="flex-row gap-2 border-t border-border bg-background px-4 pb-2 pt-3">{children.slice(0, 3)}</View>;
}
