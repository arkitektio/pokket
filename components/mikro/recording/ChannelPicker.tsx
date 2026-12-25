import { Text } from '@/components/ui/text';
import type { Channel } from '@/lib/mikro/recording/oneChannel';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

/** More than this are scrolled through sideways instead of filling the page. */
const MOST_WRAPPED = 12;

/** The picked channel, the first while the picked one is not among them. */
export const usePickedChannel = (channels: readonly Channel[]) => {
  const [picked, pick] = React.useState<number | null>(null);
  const channel = channels.some(({ index }) => index === picked) ? picked : (channels[0]?.index ?? null);
  return { channel, pick };
};

/** Which channel is told about; nothing where there is only one. */
export function ChannelPicker({ channels, channel, onPick }: { channels: readonly Channel[]; channel: number | null; onPick: (channel: number) => void }) {
  if (channels.length < 2) return null;
  const chips = channels.map(({ index, label }) => (
    <Pressable
      key={index}
      onPress={() => onPick(index)}
      accessibilityRole="button"
      accessibilityState={{ selected: index === channel }}
      className={`rounded-full px-3.5 py-1.5 active:opacity-60 ${index === channel ? 'bg-primary' : 'bg-muted'}`}
    >
      <Text className={`text-sm ${index === channel ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{label ?? `Channel ${index}`}</Text>
    </Pressable>
  ));
  if (channels.length > MOST_WRAPPED) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {chips}
      </ScrollView>
    );
  }
  return <View className="flex-row flex-wrap gap-1.5">{chips}</View>;
}
