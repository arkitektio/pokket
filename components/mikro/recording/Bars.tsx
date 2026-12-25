import type { SchematicPalette } from '@/lib/mikro/schematics/palette';
import { wavelengthToColor } from '@/lib/mikro/schematics/lightpath/lightPathModel';
import type { Span } from '@/lib/mikro/recording/timing';
import * as React from 'react';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';

/**
 * The bars the timing and the flame graph share. A source's are in the colour
 * of its light; what was recorded is hatched in grey, so that no colour is
 * taken for that of a light; what was only assumed is striped.
 */

type Paint = Pick<Span, 'light' | 'reads' | 'assumed'> & { routine?: string | null };

export type DrawnBar = Paint & {
  key: string | number;
  /** In percent of the line. */
  left: number;
  width: number;
  /** Less of itself: of another read than the one asked about. */
  faint?: boolean;
  /** How strong a bar of no colour is; how it comes, without. */
  ink?: number;
};

const STRIPE = 6;

const lightOf = ({ light }: Paint, palette: SchematicPalette) => (light?.nm != null ? palette.resolve(wavelengthToColor(light.nm)) : null);

export function BarLine({ bars, height, palette }: { bars: readonly DrawnBar[]; height: number; palette: SchematicPalette }) {
  // Pattern ids are document-wide: one page has several lines.
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const stripes = [...new Set(bars.filter((bar) => bar.assumed && !bar.reads).map((bar) => lightOf(bar, palette) ?? palette.ink))];
  const fillOf = (bar: DrawnBar) => {
    if (bar.reads) return { fill: `url(#${uid}-read)` };
    const colour = lightOf(bar, palette);
    if (bar.assumed) return { fill: `url(#${uid}-${stripes.indexOf(colour ?? palette.ink)})` };
    return colour ? { fill: colour } : { fill: palette.ink, fillOpacity: bar.ink ?? (bar.routine ? 0.2 : 0.5) };
  };
  return (
    <Svg width="100%" height={height}>
      <Defs>
        <Pattern id={`${uid}-read`} patternUnits="userSpaceOnUse" width={4} height={4} patternTransform="rotate(-45)">
          <Rect width={4} height={4} fill={palette.ink} fillOpacity={0.3} />
          <Rect width={4} height={1.5} fill={palette.ink} fillOpacity={0.6} />
        </Pattern>
        {stripes.map((colour, index) => (
          <Pattern key={colour} id={`${uid}-${index}`} patternUnits="userSpaceOnUse" width={STRIPE} height={STRIPE} patternTransform="rotate(45)">
            <Rect width={STRIPE} height={STRIPE} fill={colour} fillOpacity={0.25} />
            <Rect width={STRIPE} height={STRIPE / 2} fill={colour} fillOpacity={colour === palette.ink ? 0.5 : 1} />
          </Pattern>
        ))}
      </Defs>
      {bars.map((bar) => (
        <Rect
          key={bar.key}
          x={`${bar.left}%`}
          y={0}
          // Never nothing: a pulse of a nanosecond is still there.
          width={`${Math.max(bar.width, 0.4)}%`}
          height={height}
          rx={2}
          opacity={bar.faint ? 0.4 : 1}
          {...fillOf(bar)}
        />
      ))}
    </Svg>
  );
}
