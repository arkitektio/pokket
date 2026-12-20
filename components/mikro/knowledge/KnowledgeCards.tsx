import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import type { ListEntityFragment, ListEntityKindFragment } from '@/lib/mikro/api/graphql';
import { dayLabel, mikroRoute } from '@/lib/mikro/format';
import { CATEGORY_LABEL, kindIcon } from '@/lib/mikro/knowledge';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Link, type Href } from 'expo-router';
import { Star } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** "Slice · part of Brain": a thing's kind and what it is part of. */
export const entityLine = (entity: ListEntityFragment) =>
  [entity.kind.label, entity.partOf ? `part of ${entity.partOf.name}` : null].filter(Boolean).join(' · ');

/** A kind as a card (orkestrator's `EntityKindCard`): its glyph, name, category, how many there are. */
export function KindCard({ kind }: { kind: ListEntityKindFragment }) {
  const colors = useThemeColors();
  const glyph = kindIcon(kind);
  return (
    <Link href={mikroRoute.entityKind(kind.id) as Href} asChild>
      <Pressable className="flex-1 gap-2.5 overflow-hidden rounded-2xl border border-border bg-card p-3 active:opacity-80">
        <View pointerEvents="none" className="absolute -bottom-4 -right-3 opacity-10">
          {React.createElement(glyph, { size: 88, strokeWidth: 1.2, color: colors.primary })}
        </View>
        <View className="flex-row items-start justify-between">
          <KindTile kind={kind} size={34} />
          {kind.pinned ? <Star size={13} color={colors.primary} fill={colors.primary} /> : null}
        </View>
        <View>
          <Text numberOfLines={1} className="text-sm font-semibold text-foreground">
            {kind.label}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {CATEGORY_LABEL[kind.category]}
            {kind.key && kind.key.toLowerCase() !== kind.label.toLowerCase() ? ` · ${kind.key}` : ''}
          </Text>
        </View>
        <Text className="text-xs text-muted-foreground">
          <Text className="text-xs font-semibold text-foreground">{kind.entityCount}</Text> {kind.entityCount === 1 ? 'entity' : 'entities'}
        </Text>
      </Pressable>
    </Link>
  );
}

/** An entity as a card (orkestrator's `EntityCard`): its kind, name, what it is part of, when it was recorded. */
export function EntityCard({ entity }: { entity: ListEntityFragment }) {
  return (
    <Link href={mikroRoute.entity(entity.id) as Href} asChild>
      <Pressable className="flex-1 gap-2 rounded-2xl border border-border bg-card p-3 active:opacity-80">
        <View className="flex-row items-center gap-2">
          <KindTile kind={entity.kind} size={26} />
          <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
            {entity.kind.label}
          </Text>
        </View>
        <View>
          <Text numberOfLines={1} className="text-sm font-semibold text-foreground">
            {entity.name}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {entity.partOf ? `part of ${entity.partOf.name}` : CATEGORY_LABEL[entity.kind.category]}
          </Text>
        </View>
        <Text className="text-[11px] text-muted-foreground">{dayLabel(entity.createdAt)}</Text>
      </Pressable>
    </Link>
  );
}

/** An entity as a row: its kind's glyph, its name, its kind and whole. */
export function EntityRow({ entity, trailing }: { entity: ListEntityFragment; trailing?: string }) {
  return (
    <Link href={mikroRoute.entity(entity.id) as Href} asChild>
      <Pressable className="flex-row items-center gap-3 px-4 py-3 active:bg-muted">
        <KindTile kind={entity.kind} size={32} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[15px] font-medium text-foreground">
            {entity.name}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {entityLine(entity)}
          </Text>
        </View>
        {trailing ? <Text className="text-xs text-muted-foreground">{trailing}</Text> : null}
      </Pressable>
    </Link>
  );
}

/** Cards two to a row; an odd one out keeps its width. */
export function CardPairs<T>({ items, render, keyOf }: { items: readonly T[]; render: (item: T) => React.ReactNode; keyOf: (item: T) => string }) {
  const rows: T[][] = [];
  for (let at = 0; at < items.length; at += 2) rows.push(items.slice(at, at + 2));
  return (
    <View className="gap-2.5 px-4">
      {rows.map((row) => (
        <View key={row.map(keyOf).join('|')} className="flex-row gap-2.5">
          {row.map((item) => (
            <React.Fragment key={keyOf(item)}>{render(item)}</React.Fragment>
          ))}
          {row.length === 1 ? <View className="flex-1" /> : null}
        </View>
      ))}
    </View>
  );
}
