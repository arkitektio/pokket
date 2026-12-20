import * as React from 'react';
import { View } from 'react-native';

type Colors = readonly (readonly number[] | null)[] | null | undefined;

/**
 * An option's colours as small dots, after orkestrator's `ColorDots`: each a
 * channel's colour on a lens, say. Nothing when it has none.
 */
export function ColorDots({ colors }: { colors: Colors }) {
  const shown = (colors ?? []).filter((rgba): rgba is readonly number[] => Array.isArray(rgba));
  if (shown.length === 0) return null;
  return (
    <View className="flex-row items-center gap-0.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((rgba, index) => (
        <View
          key={index}
          className="h-2.5 w-2.5 rounded-full border border-border"
          style={{ backgroundColor: `rgba(${rgba[0] ?? 0}, ${rgba[1] ?? 0}, ${rgba[2] ?? 0}, ${(rgba[3] ?? 255) / 255})` }}
        />
      ))}
    </View>
  );
}

export const hasColors = (colors: Colors): boolean => (colors ?? []).some((rgba) => Array.isArray(rgba));
