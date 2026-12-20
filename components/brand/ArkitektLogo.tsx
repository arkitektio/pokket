import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

/**
 * Arkitekt's cube, as orkestrator's `ArkitektLogo`: the frame in the
 * foreground colour, the cube inside it in the brand's.
 */
export function ArkitektLogo({ size = 104 }: { size?: number }) {
  const colors = useThemeColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 2603 2602" fill="none" accessibilityLabel="Arkitekt">
      <Path
        d="M1298.5 184c1.9-1.1 4.2-1.1 6 0l963.6 559.2c1.9 1.1 3 3 3 5.2v1118.4c0 2.2-1.1 4.1-3 5.2l-963.8 559.3c-1.7 1-3.9 1.1-5.7.2L335.2 1952.2c-2-1-3.3-3.1-3.3-5.4V748.3c0-2.1 1.1-4.1 3-5.2z"
        stroke={colors.foreground}
        strokeWidth={74}
      />
      <Path d="M1288.5 1301 325.4 1951.5M2264.6 1873.5 1288.5 1301M1301.5 182v701.7" stroke={colors.foreground} strokeWidth={74} />
      <Path
        d="M1308.9 700.6c3-1.6 6.5-1.6 9.5 0l562.7 303.6c3.2 1.7 5.2 5.1 5.2 8.8V1619c0 3.7-2 7-5.2 8.8l-563 303.8c-2.8 1.5-6.1 1.6-9 .3l-562.3-260.1c-3.5-1.6-5.8-5.2-5.8-9.1V1013c0-3.7 2-7 5.3-8.8z"
        fill={colors.primary}
      />
    </Svg>
  );
}
