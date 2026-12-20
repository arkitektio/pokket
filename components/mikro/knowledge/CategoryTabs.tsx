import { Text } from '@/components/ui/text';
import { CATEGORIES, CATEGORY_ICON, CATEGORY_PLURAL } from '@/lib/mikro/knowledge';
import type { KindCategory } from '@/lib/mikro/api/graphql';
import { selectHaptic } from '@/lib/motion';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/**
 * Specimens, structures, reagents: orkestrator's category tabs. Taps only,
 * no swiping between them: on Home a sideways swipe moves between modules.
 */
export function CategoryTabs({
  active,
  onSelect,
  categories = CATEGORIES,
}: {
  active: KindCategory;
  onSelect: (category: KindCategory) => void;
  categories?: readonly KindCategory[];
}) {
  const colors = useThemeColors();
  return (
    <View accessibilityRole="tablist" className="flex-row gap-1 rounded-2xl border border-border bg-card p-1">
      {categories.map((category) => {
        const on = category === active;
        const Icon = CATEGORY_ICON[category];
        return (
          <Pressable
            key={category}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              selectHaptic();
              onSelect(category);
            }}
            className={`h-9 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl ${on ? 'border border-primary/35 bg-primary/15' : ''}`}
          >
            <Icon size={14} color={on ? colors.foreground : colors.mutedForeground} />
            <Text className={`text-[13px] ${on ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{CATEGORY_PLURAL[category]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
