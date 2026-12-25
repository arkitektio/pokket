import {ChannelPicker, usePickedChannel} from '@/components/mikro/recording/ChannelPicker';
import {RecordedBoxes} from '@/components/mikro/recording/RecordedBoxes';
import {CodeButton} from '@/components/mikro/recording/RecordingCode';
import {Text} from '@/components/ui/text';
import {useGetLensChannelsQuery} from '@/lib/mikro/api/graphql';
import {channelsToPick} from '@/lib/mikro/recording/oneChannel';
import {channelNames, type RecordedPosition} from '@/lib/mikro/recording/recordedGroups';
import type {RecordedLike} from '@/lib/mikro/recording/recordingAt';
import {useDatasetRecording} from '@/lib/mikro/recording/useRecording';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import {X} from 'lucide-react-native';
import * as React from 'react';
import {ActivityIndicator, Modal, Pressable, ScrollView, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {layerCoverage, recordingPlaces, recordingView, type Coverage} from './coverage';
import type {ViewerLayer} from './model';
import type {Position} from './plan';

/**
 * How what the viewer shows was recorded: orkestrator's probe metadata. Per
 * lens, a channel at a time, and worked out anew as z, t and the layers change.
 */

/** How what is on screen was recorded, worked out anew as z, t and the layers change. */
function RecordedHere({dataset, coverages, positions, channel}: {dataset: RecordedLike; coverages: readonly Coverage[]; positions: readonly RecordedPosition<null>[]; channel: number | null}) {
  const view = React.useMemo(() => recordingView(coverages), [coverages]);
  return (
    <>
      <RecordedBoxes dataset={dataset} positions={positions} channel={channel} />
      {dataset.recording?.blocks.length ? <CodeButton dataset={dataset} view={view} /> : null}
    </>
  );
}

/** One lens: how what its layers show was recorded. */
function LensRecording({lensId, name, coverages}: {lensId: string; name: string; coverages: readonly Coverage[]}) {
  const colors = useThemeColors();
  const lens = useGetLensChannelsQuery({variables: {id: lensId}, fetchPolicy: 'cache-first'});
  const recording = useDatasetRecording(lens.data?.lens.__typename === 'ArrayLens' ? lens.data.lens.dataset.id : null);
  const {recorded} = recording;
  const loading = lens.loading || recording.loading;
  const error = lens.error ?? recording.error;
  const anchors = lens.data?.lens.activeAnchors;
  const named = React.useMemo(() => channelNames(anchors ?? []), [anchors]);
  const positions = React.useMemo(() => recordingPlaces(coverages, named), [coverages, named]);
  const channels = React.useMemo(() => channelsToPick(positions), [positions]);
  const {channel, pick} = usePickedChannel(channels);

  return (
    <View className="gap-2 px-4 pt-4">
      <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" numberOfLines={1}>
        {name}
      </Text>
      {loading && !recorded ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text className="text-xs text-destructive">{error.message}</Text> : null}
      {recorded ? (
        <>
          <ChannelPicker channels={channels} channel={channel} onPick={pick} />
          <RecordedHere dataset={recorded} coverages={coverages} positions={positions} channel={channels.length > 1 ? channel : null} />
        </>
      ) : null}
      {!recorded && !loading && !error ? <Text className="text-xs text-muted-foreground">It has no recording of how it was made.</Text> : null}
    </View>
  );
}

/** The lenses the drawn layers read, each with what its layers show at `position`. */
export const lensesShown = (layers: readonly ViewerLayer[], position: Position) => {
  const lenses = new Map<string, {name: string; coverages: Coverage[]}>();
  for (const layer of layers) {
    const entry = lenses.get(layer.lensId) ?? {name: layer.name.split(' · ')[0], coverages: []};
    entry.coverages.push(layerCoverage(layer, position));
    lenses.set(layer.lensId, entry);
  }
  return [...lenses].map(([lensId, entry]) => ({lensId, ...entry}));
};

/** The viewer's Info sheet: how the slice on screen was recorded. */
export function RecordingSheet({
  open,
  onClose,
  layers,
  position,
}: {
  open: boolean;
  onClose: () => void;
  /** The drawn, visible layers. */
  layers: readonly ViewerLayer[];
  position: Position;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const lenses = React.useMemo(() => lensesShown(layers, position), [layers, position]);

  return (
    <Modal transparent visible={open} animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose} accessibilityLabel="Close info" />
      <View style={{paddingBottom: insets.bottom + 12, maxHeight: '60%'}} className="rounded-t-2xl border-t border-border bg-card">
        <View className="flex-row items-center px-4 pb-1 pt-3">
          <View className="flex-1">
            <Text className="text-base font-semibold text-card-foreground">Info</Text>
            <Text className="text-xs text-muted-foreground">How what is showing was recorded; it follows z, t and the layers.</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" className="active:opacity-60">
            <X size={20} color={colors.mutedForeground} />
          </Pressable>
        </View>
        <ScrollView>
          {open && lenses.length ? (
            lenses.map(lens => <LensRecording key={lens.lensId} {...lens} />)
          ) : (
            <Text className="px-4 py-4 text-xs text-muted-foreground">No image layer is showing.</Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
