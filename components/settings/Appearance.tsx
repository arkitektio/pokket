import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useAppearance, type Appearance as Choice } from '@/lib/theme/appearance';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Moon, Smartphone, Sun, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

/** orkestrator's ColorModeField: the same three, in the same order. */
const OPTIONS: { value: Choice; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Smartphone },
];

/** Light, dark, or whatever the phone is using. */
export function Appearance() {
  const colors = useThemeColors();
  const { appearance, setAppearance } = useAppearance();
  return (
    <Card className="gap-3 border-border bg-card p-3">
      <View className="flex-row gap-1 rounded-xl bg-muted p-1" accessibilityRole="radiogroup">
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const on = appearance === value;
          return (
            <Pressable
              key={value}
              onPress={() => setAppearance(value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-lg py-2 ${on ? 'bg-card shadow-sm' : ''}`}
            >
              <Icon size={15} color={on ? colors.foreground : colors.mutedForeground} />
              <Text className={`text-sm ${on ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text className="px-1 text-xs text-muted-foreground">System follows your phone, and changes with it.</Text>
    </Card>
  );
}
