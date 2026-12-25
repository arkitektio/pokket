import { ChannelPicker, usePickedChannel } from '@/components/mikro/recording/ChannelPicker';
import { CodeButton } from '@/components/mikro/recording/RecordingCode';
import { RecordedBoxes } from '@/components/mikro/recording/RecordedBoxes';
import { Text } from '@/components/ui/text';
import { type ChannelNameAnchorFragment, useGetLensChannelsQuery } from '@/lib/mikro/api/graphql';
import { channelsToPick } from '@/lib/mikro/recording/oneChannel';
import { channelNames, wholePositions } from '@/lib/mikro/recording/recordedGroups';
import type { RecordedLike } from '@/lib/mikro/recording/recordingAt';
import { useDatasetRecording } from '@/lib/mikro/recording/useRecording';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';

const NO_ANCHORS: readonly ChannelNameAnchorFragment[] = [];

/** How all of a dataset was recorded, a channel at a time where channels differ. `anchors` name its channels. */
export function Whole({ dataset, anchors = NO_ANCHORS }: { dataset: RecordedLike; anchors?: readonly ChannelNameAnchorFragment[] }) {
  const positions = React.useMemo(() => wholePositions(dataset, channelNames(anchors)), [dataset, anchors]);
  const channels = React.useMemo(() => channelsToPick(positions), [positions]);
  const { channel, pick } = usePickedChannel(channels);
  return (
    <>
      <ChannelPicker channels={channels} channel={channel} onPick={pick} />
      <RecordedBoxes dataset={dataset} positions={positions} channel={channels.length > 1 ? channel : null} />
      {dataset.recording?.blocks.length ? <CodeButton dataset={dataset} /> : null}
    </>
  );
}

/** A dataset's Recording tab (orkestrator's Acquisition tab): what its recording says. */
export function DatasetRecording({ dataset, lens }: { dataset: string; lens?: string | null }) {
  const colors = useThemeColors();
  const { recorded, loading, error } = useDatasetRecording(dataset);
  const { data } = useGetLensChannelsQuery({ variables: { id: lens ?? '' }, skip: !lens, fetchPolicy: 'cache-first' });
  if (loading && !recorded) return <ActivityIndicator className="mt-6" color={colors.primary} />;
  return (
    <View className="mx-3 mt-4 gap-3">
      {error ? <Text className="text-sm text-destructive">{error.message}</Text> : null}
      {recorded ? <Whole dataset={recorded} anchors={data?.lens.activeAnchors} /> : null}
      {!error && !recorded ? <Text className="mx-2 text-sm text-muted-foreground">It has no recording of how it was made.</Text> : null}
    </View>
  );
}
