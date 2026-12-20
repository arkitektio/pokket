import { kindIcon } from '@/lib/mikro/knowledge';
import type { KindCategory } from '@/lib/mikro/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import type { LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';
import { KindSymbol } from './KindSymbol';

/**
 * A kind's glyph in a square tile, always in the brand colour on the brand
 * tint: the same for every kind, so the word on it is what tells them apart.
 */
export function KindTile({
  kind,
  icon,
  size = 36,
  round = false,
}: {
  kind?: { id?: string | null; key?: string | null; label?: string | null; category?: KindCategory | null; symbol?: { hash: string } | null } | null;
  icon?: LucideIcon;
  size?: number;
  round?: boolean;
}) {
  const colors = useThemeColors();
  const glyph = icon ?? kindIcon(kind ?? {});
  return (
    <View
      style={{ width: size, height: size, borderRadius: round ? size / 2 : size * 0.3 }}
      className="items-center justify-center border border-primary/25 bg-primary/15"
    >
      {kind?.symbol && kind.id ? (
        // Its own symbol when it has one (a LOGO blok); the glyph by its name while that comes, or without one.
        <View style={{ width: size * 0.72, height: size * 0.72 }}>
          <KindSymbol kindId={kind.id} fallback={React.createElement(glyph, { size: size * 0.48, color: colors.primary })} />
        </View>
      ) : (
        React.createElement(glyph, { size: size * 0.48, color: colors.primary })
      )}
    </View>
  );
}
