import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

export const Heading = ({ children, about }: { children: React.ReactNode; about?: string | null }) => (
  <Text className="pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
    {children}
    {about ? <Text className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground"> · {about}</Text> : null}
  </Text>
);

/** A name and what it was; `note` says how that is known, `why` why it was taken to be so. */
export const Row = ({ label, value, note, why }: { label: string; value: React.ReactNode; note?: string | null; why?: string | null }) => (
  <View className="flex-row gap-3">
    <Text className="w-28 text-xs text-muted-foreground">{label}</Text>
    <View className="flex-1">
      <Text className="text-xs text-foreground" selectable>
        {value}
        {note ? <Text className="text-xs text-muted-foreground"> · {note}</Text> : null}
      </Text>
      {why ? <Text className="text-[11px] italic text-muted-foreground">{why}</Text> : null}
    </View>
  </View>
);

/** Something few people look for, one tap away. Its host may hold whether it is open, to keep several alike. */
export function Fold({ title, open: held, onOpenChange, children }: { title: string; open?: boolean; onOpenChange?: (open: boolean) => void; children: React.ReactNode }) {
  const colors = useThemeColors();
  const [own, setOwn] = React.useState(false);
  const open = held ?? own;
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <View className="gap-1">
      <Pressable onPress={() => (onOpenChange ?? setOwn)(!open)} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: open }} className="flex-row items-center gap-1 self-start py-1 active:opacity-60">
        <Chevron size={14} color={colors.mutedForeground} />
        <Text className="text-xs text-muted-foreground">{title}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}
