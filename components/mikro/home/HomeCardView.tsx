import { MIKRO_ICONS } from '@/components/mikro/rows';
import { SnapshotImage } from '@/components/mikro/SnapshotImage';
import { Text } from '@/components/ui/text';
import { LineageNodeKind, type HomeTileFragment } from '@/lib/mikro/api/graphql';
import { mikroRoute } from '@/lib/mikro/format';
import type { HomeCard } from '@/lib/mikro/home/roots';
import { showDetail } from '@/lib/navigation';
import { relative } from '@/lib/relative';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import type { LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

const HALF = 124;
const WIDE = 208;
const GAP = 4;

const routeOf = (card: HomeCard) =>
  card.kind === LineageNodeKind.File ? mikroRoute.file(card.id) : card.kind === LineageNodeKind.Dataset ? mikroRoute.arrayDataset(card.id) : mikroRoute.tableDataset(card.id);

const KIND_ICON: Partial<Record<LineageNodeKind, LucideIcon>> = {
  [LineageNodeKind.File]: MIKRO_ICONS.file,
  [LineageNodeKind.Dataset]: MIKRO_ICONS.arrayDataset,
};

function Tile({ tile, height }: { tile: HomeTileFragment; height: number }) {
  return (
    <Pressable onPress={() => showDetail(mikroRoute.arrayDataset(tile.id))} accessibilityRole="link" accessibilityLabel={tile.name} className="active:opacity-70">
      <SnapshotImage snapshot={tile.latestSnapshot} icon={MIKRO_ICONS.arrayDataset} width="100%" height={height} radius={8} />
    </Pressable>
  );
}

/** A file's images as orkestrator's spiral begins: the first the largest, the next two beside it. */
function Tiles({ card }: { card: HomeCard }) {
  const [first, ...rest] = card.tiles;
  if (!first) return null;
  const height = card.tiles.length > 1 ? WIDE : HALF;
  if (!rest.length) return <Tile tile={first} height={height} />;
  const small = (height - GAP * (rest.length - 1)) / rest.length;
  return (
    <View className="flex-row" style={{ gap: GAP }}>
      <View style={{ flex: 1.618 }}>
        <Tile tile={first} height={height} />
      </View>
      <View style={{ flex: 1, gap: GAP }}>
        {rest.map((tile) => (
          <Tile key={tile.id} tile={tile} height={small} />
        ))}
      </View>
    </View>
  );
}

/** One thing on Mikro's home: what it is, then its picture, or a file's first images. The card opens the thing, a picture in it that image. */
export const HomeCardView = React.memo(function HomeCardView({ card }: { card: HomeCard }) {
  const colors = useThemeColors();
  const Icon = KIND_ICON[card.kind] ?? MIKRO_ICONS.tableDataset;
  const file = card.kind === LineageNodeKind.File;
  return (
    <Pressable
      onPress={() => showDetail(routeOf(card))}
      accessibilityRole="link"
      className={`flex-1 gap-2 rounded-2xl border p-2 active:opacity-80 ${file ? 'border-primary/25 bg-primary/5' : 'border-border/60 bg-card'}`}
    >
      <View className="px-1 pt-0.5">
        <View className="flex-row items-center gap-1.5">
          <Icon size={13} color={file ? colors.primary : colors.mutedForeground} />
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px] font-medium text-foreground">
            {card.name.trim() || 'Unnamed'}
          </Text>
        </View>
        <Text numberOfLines={1} className="text-[11px] text-muted-foreground">
          {[relative(card.createdAt), card.detail].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {card.tiles.length ? (
        <View>
          <Tiles card={card} />
          {card.hidden > 0 ? (
            <View pointerEvents="none" className="absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-2 py-0.5">
              <Text className="text-[11px] text-white">+{card.hidden} more</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={{ height: HALF }} className="items-center justify-center rounded-lg bg-muted/40">
          <Icon size={32} color={colors.mutedForeground} opacity={0.4} />
        </View>
      )}
    </Pressable>
  );
});

/** Where a card will be. */
export function CardSkeleton() {
  return (
    <View className="flex-1 gap-2 rounded-2xl border border-border/60 p-2">
      <View className="gap-1.5 px-1 pt-1">
        <View className="h-3 w-3/4 rounded bg-muted" />
        <View className="h-2.5 w-1/2 rounded bg-muted/60" />
      </View>
      <View style={{ height: HALF }} className="rounded-lg bg-muted/50" />
    </View>
  );
}
