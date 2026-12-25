import {useBrand, useThemeColors} from '@/lib/theme/BrandProvider';
import {useScheme} from '@/lib/theme/appearance';
import {buildBrandTokens, type ColorScheme} from '@/lib/theme/brandTokens';
import * as React from 'react';
import {Platform} from 'react-native';
import {COOL, ENERGY, WARM} from './scene';

/**
 * What a schematic paints with. orkestrator's drawings inherit `currentColor`
 * and read `var(--chart-*)`; react-native-svg takes neither, so the scenes
 * name their colours and this resolves the names against the theme.
 */

export const MONO = Platform.select({ios: 'Menlo', default: 'monospace'});

export type SchematicPalette = {
  /** The ink every solid and label is drawn in: the text colour. */
  ink: string;
  /** Holes (a bore, a pinhole): dark in either theme. */
  hole: string;
  /** A scene's colour as a colour string; no colour is the ink. */
  resolve: (color?: string) => string;
};

/**
 * `wavelengthToColor` lifts its channels to read on a dark panel; on a light
 * card that washes a green or yellow beam out, so the light theme darkens it.
 */
const deepen = (color: string, scheme: ColorScheme) => {
  if (scheme === 'dark') return color;
  const match = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
  if (!match) return color;
  const [r, g, b] = match.slice(1).map(channel => Math.round(Number(channel) * 0.72));
  return `rgb(${r}, ${g}, ${b})`;
};

export function buildSchematicPalette(ink: string, hue: number, chroma: number, scheme: ColorScheme): SchematicPalette {
  const tokens = buildBrandTokens(hue, chroma, scheme);
  const energy = `hsl(${tokens['--chart-3']})`;
  // chart-1 is pale in both schemes: on a light card a deeper shade reads.
  const warm = `hsl(${tokens[scheme === 'light' ? '--chart-4' : '--chart-1']})`;
  const cool = `hsl(${tokens['--chart-2']})`;
  return {
    ink,
    hole: 'black',
    resolve: color => {
      if (!color || color === 'currentColor') return ink;
      if (color === ENERGY) return energy;
      if (color === WARM) return warm;
      if (color === COOL) return cool;
      return deepen(color, scheme);
    },
  };
}

export function useSchematicPalette(): SchematicPalette {
  const colors = useThemeColors();
  const {hue, chroma} = useBrand();
  const scheme = useScheme();
  return React.useMemo(() => buildSchematicPalette(colors.foreground, hue, chroma, scheme), [colors.foreground, hue, chroma, scheme]);
}
