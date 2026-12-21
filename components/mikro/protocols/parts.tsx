import { Text } from '@/components/ui/text';
import { type ProtocolRoleFragment, RoleDirection } from '@/lib/mikro/api/graphql';
import { DIRECTION_LABEL, roleSentence } from '@/lib/mikro/protocols';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ArrowDownToLine, ArrowUpFromLine, Check, ChevronRight, Repeat, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

export const DIRECTION_ICON: Record<RoleDirection, LucideIcon> = {
  [RoleDirection.In]: ArrowDownToLine,
  [RoleDirection.Through]: Repeat,
  [RoleDirection.Out]: ArrowUpFromLine,
};

export const DIRECTION_ORDER = [RoleDirection.Through, RoleDirection.In, RoleDirection.Out];

/** A section's title over a protocol's or a run's parts. */
export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View className="gap-1.5 pt-5">
    <Text className="px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</Text>
    {children}
  </View>
);

/**
 * One role (or parameter) as a row: its @key, what it takes, and what fills
 * it so far. `onPress` makes it a place to fill it from; `done` ticks it.
 */
export function RoleRow({
  role,
  value,
  done,
  warn,
  onPress,
}: {
  role: ProtocolRoleFragment;
  value?: string;
  done?: boolean;
  warn?: boolean;
  onPress?: () => void;
}) {
  const colors = useThemeColors();
  const Icon = DIRECTION_ICON[role.direction];
  return (
    <Pressable disabled={!onPress} onPress={onPress} className="flex-row items-center gap-3 px-4 py-2.5 active:bg-muted">
      <View className="h-8 w-8 items-center justify-center rounded-full bg-primary/10">
        {done ? <Check size={15} color={colors.primary} /> : <Icon size={15} color={warn ? colors.destructive : colors.primary} />}
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className={`text-[15px] font-semibold ${warn ? 'text-destructive' : 'text-foreground'}`}>
          @{role.key}
          <Text className="text-xs font-normal text-muted-foreground">{`  ${DIRECTION_LABEL[role.direction].toLowerCase()}`}</Text>
        </Text>
        <Text numberOfLines={2} className="text-xs text-muted-foreground">
          {value || roleSentence(role)}
        </Text>
      </View>
      {onPress ? <ChevronRight size={16} color={colors.mutedForeground} /> : null}
    </Pressable>
  );
}

/** A value noted (or to note): #key, its label, the value. */
export function ValueRow({ name, label, value, warn, onPress }: { name: string; label?: string | null; value?: string; warn?: boolean; onPress?: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable disabled={!onPress} onPress={onPress} className="flex-row items-center gap-3 px-4 py-2.5 active:bg-muted">
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className={`text-[15px] font-semibold ${warn ? 'text-destructive' : 'text-foreground'}`}>
          #{name}
          {label ? <Text className="text-xs font-normal text-muted-foreground">{`  ${label}`}</Text> : null}
        </Text>
      </View>
      <Text numberOfLines={1} className={`max-w-[50%] text-[15px] ${value ? 'text-foreground' : 'text-muted-foreground'}`}>
        {value || (onPress ? 'Note it' : '—')}
      </Text>
      {onPress ? <ChevronRight size={16} color={colors.mutedForeground} /> : null}
    </Pressable>
  );
}
