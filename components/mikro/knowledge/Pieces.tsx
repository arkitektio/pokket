import { KindTile } from '@/components/mikro/knowledge/KindTile';
import { Text } from '@/components/ui/text';
import type { KindCategory } from '@/lib/mikro/api/graphql';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { Link, type Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** A knowledge page's top: the kind's glyph large, the name, a line and chips under it. */
export function KnowledgeHeader({
  kind,
  title,
  line,
  chips,
  children,
}: {
  kind: { key?: string | null; label?: string | null; category?: KindCategory | null };
  title: string;
  line?: React.ReactNode;
  chips?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <View className="gap-3 px-4 pb-2 pt-3">
      <View className="flex-row items-center gap-3.5">
        <KindTile kind={kind} size={54} />
        <View className="min-w-0 flex-1 gap-1">
          <Text selectable numberOfLines={2} className="text-[26px] font-bold leading-8 tracking-tight text-foreground">
            {title}
          </Text>
          {line ? <Text className="text-[13px] text-muted-foreground">{line}</Text> : null}
        </View>
      </View>
      {chips ? <View className="flex-row flex-wrap gap-1.5">{chips}</View> : null}
      {children}
    </View>
  );
}

/** A small label: the category, the key, "Pinned". `on` wears the brand tint. */
export const Tag = ({ children, on = false }: { children: React.ReactNode; on?: boolean }) => (
  <Text
    className={`overflow-hidden rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${on ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'}`}
  >
    {children}
  </Text>
);

/** A thing as a pill that opens it: a contained kind, a part. */
export function LinkPill({ href, label, icon, kind }: { href: string; label: string; icon?: LucideIcon; kind?: { label?: string | null; key?: string | null; category?: KindCategory | null } }) {
  const colors = useThemeColors();
  return (
    <Link href={href as Href} asChild>
      <Pressable className="h-9 flex-row items-center gap-1.5 rounded-full border border-border bg-card pl-1.5 pr-3 active:bg-muted">
        {kind ? <KindTile kind={kind} icon={icon} size={24} round /> : icon ? React.createElement(icon, { size: 14, color: colors.primary }) : null}
        <Text numberOfLines={1} className="max-w-[160px] text-[13px] text-foreground">
          {label}
        </Text>
      </Pressable>
    </Link>
  );
}

/** Counts side by side: "128 entities", "3 attributes". */
export function Stats({ items }: { items: [string, string][] }) {
  return (
    <View className="flex-row gap-2 px-4 pb-2">
      {items.map(([value, label]) => (
        <View key={label} className="flex-1 rounded-2xl border border-border bg-card px-3 py-2.5">
          <Text className="text-xl font-semibold text-foreground">{value}</Text>
          <Text className="text-[11px] text-muted-foreground">{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** A section's heading, with an optional note at its end. */
export const Heading = ({ title, note }: { title: string; note?: React.ReactNode }) => (
  <View className="flex-row items-baseline justify-between px-4 pb-2 pt-5">
    <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</Text>
    {typeof note === 'string' ? <Text className="text-xs text-muted-foreground">{note}</Text> : note}
  </View>
);

/** Rows in one rounded card, a line between them. */
export function CardList({ children }: { children: React.ReactNode[] }) {
  return (
    <View className="mx-4 overflow-hidden rounded-2xl border border-border bg-card">
      {children.map((child, index) => (
        <View key={index} className={index > 0 ? 'border-t border-border' : ''}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** A label and its value, on one line. */
export const FactRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <View className="flex-row gap-3 px-4 py-2.5">
    <Text className="w-28 text-sm text-muted-foreground">{label}</Text>
    {typeof value === 'string' ? (
      <Text selectable className="flex-1 text-sm text-foreground">
        {value}
      </Text>
    ) : (
      <View className="flex-1">{value}</View>
    )}
  </View>
);
