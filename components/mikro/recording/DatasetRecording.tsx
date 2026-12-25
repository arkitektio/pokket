import { ChannelPicker, usePickedChannel } from '@/components/mikro/recording/ChannelPicker';
import { CodeButton } from '@/components/mikro/recording/RecordingCode';
import { RecordedBoxes } from '@/components/mikro/recording/RecordedBoxes';
import { Text } from '@/components/ui/text';
import { type PanelAnchorFragment, useGetLensAnchorsQuery } from '@/lib/mikro/api/graphql';
import { channelAxis, channelsToPick, isAbout } from '@/lib/mikro/recording/oneChannel';
import { channelNames, wholePositions } from '@/lib/mikro/recording/recordedGroups';
import type { RecordedLike } from '@/lib/mikro/recording/recordingAt';
import { useDatasetRecording } from '@/lib/mikro/recording/useRecording';
import { AnchorCard, FileSays } from '@/lib/mikro/viewer/AnchorSheet';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';

const NO_ANCHORS: readonly PanelAnchorFragment[] = [];

/** How all of a dataset was recorded, a channel at a time where channels differ. */
export function Whole({ dataset, anchors = NO_ANCHORS }: { dataset: RecordedLike; anchors?: readonly PanelAnchorFragment[] }) {
  const named = React.useMemo(() => channelNames(anchors), [anchors]);
  const positions = React.useMemo(() => wholePositions(dataset, named), [dataset, named]);
  const channels = React.useMemo(() => channelsToPick(positions, NO_ANCHORS, named), [positions, named]);
  const { channel, pick } = usePickedChannel(channels);
  const axis = channelAxis(named, positions);
  return (
    <>
      <ChannelPicker channels={channels} channel={channel} onPick={pick} />
      <RecordedBoxes dataset={dataset} positions={positions} channel={channels.length > 1 ? channel : null} />
      <FileSays anchors={anchors.filter((anchor) => isAbout(anchor, axis, channel))} />
      {dataset.recording?.blocks.length ? <CodeButton dataset={dataset} /> : null}
    </>
  );
}

/** Whether an anchor says how its data was made, as was done before there were recordings. */
const saysHow = ({ lightPath, microscope, rig, mr, ct }: PanelAnchorFragment) => !!(lightPath || microscope || rig || mr || ct);

/** What anchors say of how a dataset was made, where nothing recorded it: a channel at a time too. */
function Older({ anchors }: { anchors: readonly PanelAnchorFragment[] }) {
  const named = React.useMemo(() => channelNames(anchors), [anchors]);
  const channels = React.useMemo(() => channelsToPick([], anchors, named), [anchors, named]);
  const { channel, pick } = usePickedChannel(channels);
  return (
    <>
      <ChannelPicker channels={channels} channel={channel} onPick={pick} />
      {anchors
        .filter((anchor) => isAbout(anchor, channelAxis(named), channel))
        .map((anchor) => (
          <AnchorCard key={anchor.id} anchor={anchor} named={channels.length > 1} />
        ))}
    </>
  );
}

/** A dataset's Recording tab (orkestrator's Acquisition tab): what its recording says, else what older anchors say. */
export function DatasetRecording({ dataset, lens }: { dataset: string; lens?: string | null }) {
  const colors = useThemeColors();
  const { recorded, loading, error } = useDatasetRecording(dataset);
  const { data } = useGetLensAnchorsQuery({ variables: { id: lens ?? '' }, skip: !lens, fetchPolicy: 'cache-first' });
  const anchors = data?.lens.activeAnchors ?? NO_ANCHORS;
  const older = React.useMemo(() => anchors.filter(saysHow), [anchors]);
  if (loading && !recorded) return <ActivityIndicator className="mt-6" color={colors.primary} />;
  return (
    <View className="mx-3 mt-4 gap-3">
      {error ? <Text className="text-sm text-destructive">{error.message}</Text> : null}
      {recorded ? <Whole dataset={recorded} anchors={anchors} /> : <Older anchors={older} />}
      {!error && !recorded && !older.length ? <Text className="mx-2 text-sm text-muted-foreground">Nobody said how it was recorded.</Text> : null}
    </View>
  );
}
