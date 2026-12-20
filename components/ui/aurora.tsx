import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * orkestrator's rail backdrop, "Aurora", turned down: the brand as a faint
 * light from the top corner. It fades out by its own bottom edge, so a box
 * of any height (Home's top, a page's header) ends without a seam.
 */
export function Aurora({ style, id = 'aurora' }: { style?: StyleProp<ViewStyle>; id?: string }) {
  const colors = useThemeColors();
  return (
    <Svg pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, style]}>
      <Defs>
        <RadialGradient id={id} cx="0%" cy="0%" rx="90%" ry="100%">
          <Stop offset="0" stopColor={colors.primary} stopOpacity={0.16} />
          <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
