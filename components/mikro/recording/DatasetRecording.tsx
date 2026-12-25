import { CodeButton } from '@/components/mikro/recording/RecordingCode';
import { RecordedBoxes } from '@/components/mikro/recording/RecordedBoxes';
import { Text } from '@/components/ui/text';
import { type PanelAnchorFragment, useGetLensAnchorsQuery } from '@/lib/mikro/api/graphql';
import { channelNames, wholePositions } from '@/lib/mikro/recording/recordedGroups';
import type { RecordedLike } from '@/lib/mikro/recording/recordingAt';
import { useDatasetRecording } from '@/lib/mikro/recording/useRecording';
import { AnchorCard } from '@/lib/mikro/viewer/AnchorSheet';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';

const NO_ANCHORS: readonly PanelAnchorFragment[] = [];

/** How all of a dataset was recorded: a box per channel where channels differ. */
export function Whole({ dataset, anchors = NO_ANCHORS }: { dataset: RecordedLike; anchors?: readonly PanelAnchorFragment[] }) {
  const positions = React.useMemo(() => wholePositions(dataset, channelNames(anchors)), [dataset, anchors]);
  return (
    <>
      {dataset.recording?.blocks.length ? <CodeButton dataset={dataset} /> : null}
      <RecordedBoxes dataset={dataset} positions={positions} />
    </>
  );
}

/** Whether an anchor says how its data was made, as was done before there were recordings. */
const saysHow = ({ lightPath, microscope, rig, mr, ct }: PanelAnchorFragment) => !!(lightPath || microscope || rig || mr || ct);

/** A dataset's Recording tab (orkestrator's Acquisition tab): what its recording says, then what older anchors say. */
export function DatasetRecording({ dataset, lens }: { dataset: string; lens?: string | null }) {
  const colors = useThemeColors();
  const { recorded, loading, error } = useDatasetRecording(dataset);
  const { data } = useGetLensAnchorsQuery({ variables: { id: lens ?? '' }, skip: !lens, fetchPolicy: 'cache-first' });
  const anchors = data?.lens.activeAnchors ?? NO_ANCHORS;
  const older = anchors.filter(saysHow);
  if (loading && !recorded) return <ActivityIndicator className="mt-6" color={colors.primary} />;
  return (
    <View className="mx-3 mt-4 gap-3">
      {error ? <Text className="text-sm text-destructive">{error.message}</Text> : null}
      {recorded ? <Whole dataset={recorded} anchors={anchors} /> : null}
      {older.map((anchor) => (
        <AnchorCard key={anchor.id} anchor={anchor} />
      ))}
      {!error && !recorded && !older.length ? <Text className="mx-2 text-sm text-muted-foreground">Nobody said how it was recorded.</Text> : null}
    </View>
  );
}
