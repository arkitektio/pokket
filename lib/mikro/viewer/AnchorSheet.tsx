import {ChannelPicker, usePickedChannel} from '@/components/mikro/recording/ChannelPicker';
import {Fold} from '@/components/mikro/recording/Rows';
import {RecordedBoxes} from '@/components/mikro/recording/RecordedBoxes';
import {CodeButton} from '@/components/mikro/recording/RecordingCode';
import {Text} from '@/components/ui/text';
import {useGetLensAnchorsQuery, type PanelAnchorFragment} from '@/lib/mikro/api/graphql';
import {CtSchematic, RigSchematic} from '@/lib/mikro/schematics/HardwareSchematics';
import {fromGraph} from '@/lib/mikro/schematics/lightpath/lightPathModel';
import {LightPathSchematic} from '@/lib/mikro/schematics/lightpath/LightPathSchematic';
import {encodingText, MR_SEQUENCE} from '@/lib/mikro/schematics/mrScene';
import {MrSchematic} from '@/lib/mikro/schematics/MrSchematic';
import {plain} from '@/lib/mikro/schematics/quantity';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import {X} from 'lucide-react-native';
import * as React from 'react';
import {ActivityIndicator, Modal, Pressable, ScrollView, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {channelAxis, channelsToPick, isAbout} from '@/lib/mikro/recording/oneChannel';
import {channelNames, type RecordedPosition} from '@/lib/mikro/recording/recordedGroups';
import type {RecordedLike} from '@/lib/mikro/recording/recordingAt';
import {useDatasetRecording} from '@/lib/mikro/recording/useRecording';
import {layerCoverage, partitionAnchors, recordingPlaces, recordingView, type Coverage} from './anchorView';
import type {ViewerLayer} from './model';
import type {Position} from './plan';

/**
 * What was recorded about what the viewer shows: orkestrator's probe metadata
 * (AnchorMetadata / AnchorSpokes). A dataset's coordinate anchors pin the
 * channel's name, its value spread, the hardware's state to coordinates; this
 * lists the ones about the slice on screen, per lens, and keeps the others one
 * tap away, because "recorded, for another timepoint" is not "never recorded".
 * The light path, rig, MR and CT are drawn as orkestrator draws them
 * (lib/mikro/schematics), with in rows only what the drawing does not say.
 */

/** A recorded value as it reads: quantities arrive as wire strings, numbers trimmed. */
export const show = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(4)));
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'object') {
    const {magnitude, unit} = value as {magnitude?: unknown; unit?: unknown};
    return magnitude !== undefined ? [show(magnitude), unit].filter(Boolean).join(' ') : null;
  }
  return String(value);
};

const percent = (value: number | null | undefined) => (value == null ? null : `${Math.round(value * 100)} %`);

const Header = ({children}: {children: string}) => (
  <Text className="pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{children}</Text>
);

const Row = ({label, value}: {label: string; value: string | null}) =>
  value ? (
    <View className="flex-row gap-3">
      <Text className="w-28 text-xs text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-xs text-foreground" selectable>
        {value}
      </Text>
    </View>
  ) : null;

type Device = {kind?: string | null; label: string; settings: {name: string; text?: string | null; number?: number | null; flag?: boolean | null; quantity?: unknown}[]};

const Devices = ({devices}: {devices: readonly Device[]}) => (
  <>
    {devices.map((device, index) => (
      <View key={`${device.label}:${index}`} className="gap-0.5 pt-1">
        <Text className="text-xs font-medium text-foreground">
          {device.label}
          {device.kind ? <Text className="text-xs text-muted-foreground"> · {device.kind}</Text> : null}
        </Text>
        {device.settings.map(setting => (
          <Row key={setting.name} label={setting.name} value={show(setting.quantity ?? setting.number ?? setting.text ?? setting.flag)} />
        ))}
      </View>
    ))}
  </>
);

/** The value spread as bars, with the window it suggests. */
function Histogram({histogram}: {histogram: NonNullable<PanelAnchorFragment['valueHistogram']>}) {
  const peak = Math.max(1, ...histogram.histogram);
  return (
    <View className="gap-1">
      <Header>Values</Header>
      {histogram.histogram.length ? (
        <View className="h-10 flex-row items-end gap-px">
          {histogram.histogram.map((count, index) => (
            <View key={index} className="flex-1 rounded-t-sm bg-primary/70" style={{height: `${Math.max(2, (count / peak) * 100)}%`}} />
          ))}
        </View>
      ) : null}
      <Row label="range" value={histogram.min != null && histogram.max != null ? `${show(histogram.min)} – ${show(histogram.max)}` : null} />
      <Row label="1–99 %" value={histogram.p1 != null && histogram.p99 != null ? `${show(histogram.p1)} – ${show(histogram.p99)}` : null} />
    </View>
  );
}

/** An instrument nobody named is known by a hash of it, which says nothing to anyone. */
const instrumentName = ({name, ref}: {name?: string | null; ref: string}) => name || (/^sha\d+:/.test(ref) ? null : ref);

const Instrument = ({title, instrument}: {title: string; instrument?: {name?: string | null; ref: string} | null}) => (
  <View className="flex-row items-baseline justify-between gap-2">
    <Header>{title}</Header>
    {instrument ? (
      <Text className="shrink text-[11px] text-muted-foreground" numberOfLines={1}>
        {instrumentName(instrument)}
      </Text>
    ) : null}
  </View>
);

/** The MR sequence as named, with its families' short names (SE/IR). */
const sequenceText = (mr: {sequenceName?: string | null; sequence?: readonly string[] | null}) => {
  const families = (mr.sequence ?? []).map(family => MR_SEQUENCE[family]?.short ?? family).join('/');
  return [mr.sequenceName, families || null].filter(Boolean).join(' · ') || null;
};

/** "velocity, in cm/s" */
const meaningText = ({quantity, unit}: NonNullable<PanelAnchorFragment['meaning']>) =>
  [quantity.toLowerCase().replaceAll('_', ' '), unit && `in ${unit}`].filter(Boolean).join(', ');

/** Every field the file had of the machine, as it called them: what is drawn or recorded says the same in fewer words. */
export function FileSays({anchors}: {anchors: readonly PanelAnchorFragment[]}) {
  const devices = anchors.flatMap(({microscope, rig, mr, ct}) => [microscope, rig, mr, ct].flatMap((one): readonly Device[] => one?.state.devices ?? []));
  if (!devices.length) return null;
  return (
    <Fold title="What the file says">
      <Devices devices={devices} />
    </Fold>
  );
}

/** Whether there is something in a card where the recording says how it was made. */
const saysMoreThanHow = ({meaning, valueHistogram, phasorCalibrations, phasorHistograms}: PanelAnchorFragment) =>
  !!(meaning || valueHistogram || phasorCalibrations.length || phasorHistograms.length);

/** One anchor without how its data was made, which its recording says. */
const withoutHow = (anchor: PanelAnchorFragment): PanelAnchorFragment => ({...anchor, lightPath: null, microscope: null, rig: null, mr: null, ct: null});

/** One anchor about what is shown: whichever of its parts it carries. `named`: its channel's name stands above it already. */
export function AnchorCard({anchor, named = false}: {anchor: PanelAnchorFragment; named?: boolean}) {
  const {lightPath} = anchor;
  const path = React.useMemo(() => (lightPath?.path ? fromGraph(lightPath.path, lightPath.state) : null), [lightPath]);
  const microscope = anchor.microscope?.state;
  const stage = microscope?.stage ? [microscope.stage.x, microscope.stage.y, microscope.stage.z].map(show).filter(Boolean).join(' / ') : null;
  // A state that only names its instrument is the light path's header, as in orkestrator.
  const microscopeRows =
    !!stage || microscope?.focus != null || microscope?.temperature != null || microscope?.humidity != null || microscope?.co2 != null;
  const rig = anchor.rig?.state;
  const mr = anchor.mr?.state;
  const ct = anchor.ct?.state;
  const empty =
    !anchor.channelLabel &&
    !anchor.meaning &&
    !anchor.valueHistogram &&
    !path &&
    !anchor.microscope &&
    !rig &&
    !mr &&
    !ct &&
    !anchor.phasorCalibrations.length &&
    !anchor.phasorHistograms.length;

  return (
    <View className="gap-1 rounded-xl border border-border bg-background/60 p-3">
      {anchor.channelLabel && !named ? (
        <View className="self-start rounded-full bg-primary/15 px-2.5 py-0.5">
          <Text className="text-xs font-semibold text-foreground">{anchor.channelLabel.label}</Text>
        </View>
      ) : null}
      {anchor.meaning ? <Row label="values" value={meaningText(anchor.meaning)} /> : null}
      {anchor.valueHistogram ? <Histogram histogram={anchor.valueHistogram} /> : null}
      {path ? (
        <View className="gap-1">
          <Instrument title="Light path" instrument={anchor.lightPath?.instrument} />
          <LightPathSchematic path={path} />
        </View>
      ) : null}
      {anchor.microscope && (microscopeRows || !path) ? (
        <View className="gap-0.5">
          <Instrument title="Microscope" instrument={path ? null : anchor.microscope.instrument} />
          <Row label="stage" value={stage || null} />
          <Row label="focus" value={show(microscope?.focus)} />
          <Row label="temperature" value={show(microscope?.temperature)} />
          <Row label="humidity" value={percent(microscope?.humidity)} />
          <Row label="CO₂" value={percent(microscope?.co2)} />
          {path ? null : <Devices devices={microscope?.devices ?? []} />}
        </View>
      ) : null}
      {rig ? (
        <View className="gap-0.5">
          <Instrument title="Rig" instrument={anchor.rig?.instrument} />
          <RigSchematic state={rig} />
        </View>
      ) : null}
      {mr ? (
        <View className="gap-0.5">
          <Instrument title="MR" instrument={anchor.mr?.instrument} />
          <MrSchematic state={mr} />
          <Row label="sequence" value={sequenceText(mr)} />
          <Row label="phase enc." value={encodingText(mr.phaseEncoding)} />
          <Row label="slice enc." value={encodingText(mr.sliceEncoding)} />
          <Row label="readout" value={show(mr.totalReadoutTime)} />
          <Row label="accel." value={mr.inPlaneAcceleration ? `R ${plain(mr.inPlaneAcceleration)}` : null} />
          <Row label="gradient" value={mr.diffusion?.direction?.length ? mr.diffusion.direction.map(component => component.toFixed(2)).join(', ') : null} />
        </View>
      ) : null}
      {ct ? (
        <View className="gap-0.5">
          <Instrument title="CT" instrument={anchor.ct?.instrument} />
          <CtSchematic state={ct} />
          <Row label="slice" value={show(ct.sliceThickness)} />
          <Row label="kernel" value={show(ct.convolutionKernel)} />
          <Row label="CTDIvol" value={show(ct.doseIndex)} />
          <Row label="exposure" value={show(ct.exposure)} />
          <Row label="projections" value={show(ct.projections)} />
          <Row label="contrast" value={show(ct.contrastAgent)} />
        </View>
      ) : null}
      <FileSays anchors={[path ? anchor : {...anchor, microscope: null}]} />
      {anchor.phasorCalibrations.length || anchor.phasorHistograms.length ? (
        <View className="gap-0.5">
          <Header>Phasor</Header>
          {anchor.phasorCalibrations.map(calibration => (
            <Row
              key={calibration.id}
              label={`h${calibration.harmonic} calibration`}
              value={[
                calibration.phaseOffset != null && `φ ${calibration.phaseOffset.toFixed(3)}`,
                calibration.modulationFactor != null && `m ${calibration.modulationFactor.toFixed(3)}`,
                calibration.reference,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
          {anchor.phasorHistograms.map(histogram => (
            <Row
              key={histogram.id}
              label={`h${histogram.harmonic} distribution`}
              value={`${histogram.axis} · ${histogram.bins}² bins · ${histogram.calibrated ? 'calibrated' : 'uncalibrated'}${histogram.total != null ? ` · n=${histogram.total}` : ''}`}
            />
          ))}
        </View>
      ) : null}
      {empty ? <Text className="text-xs text-muted-foreground">No metadata recorded.</Text> : null}
    </View>
  );
}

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

/** One lens: its anchors about what is shown, and how many are about something else. */
function LensAnchors({lensId, name, coverages}: {lensId: string; name: string; coverages: readonly Coverage[]}) {
  const colors = useThemeColors();
  const [others, setOthers] = React.useState(false);
  const {data, loading, error} = useGetLensAnchorsQuery({variables: {id: lensId}, fetchPolicy: 'cache-first'});
  const anchors = data?.lens.activeAnchors;
  const {recorded} = useDatasetRecording(data?.lens.__typename === 'ArrayLens' ? data.lens.dataset.id : null);
  const named = React.useMemo(() => channelNames(anchors ?? []), [anchors]);
  const {active, hidden} = React.useMemo(() => partitionAnchors(anchors ?? [], coverages), [anchors, coverages]);
  const positions = React.useMemo(() => recordingPlaces(coverages, named), [coverages, named]);
  const channels = React.useMemo(() => channelsToPick(positions, active, named), [positions, active, named]);
  const {channel, pick} = usePickedChannel(channels);
  const several = channels.length > 1;
  const about = active.filter(anchor => isAbout(anchor, channelAxis(named), channel));

  return (
    <View className="gap-2 px-4 pt-4">
      <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" numberOfLines={1}>
        {name}
      </Text>
      {loading && !anchors ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text className="text-xs text-destructive">{error.message}</Text> : null}
      <ChannelPicker channels={channels} channel={channel} onPick={pick} />
      {recorded ? about.filter(saysMoreThanHow).map(anchor => <AnchorCard key={anchor.id} anchor={withoutHow(anchor)} named={several} />) : null}
      {recorded ? <RecordedHere dataset={recorded} coverages={coverages} positions={positions} channel={several ? channel : null} /> : null}
      {recorded ? <FileSays anchors={about} /> : null}
      {anchors && !anchors.length && !recorded ? <Text className="text-xs text-muted-foreground">Nothing was recorded for this dataset.</Text> : null}
      {anchors?.length && !active.length && !recorded ? <Text className="text-xs text-muted-foreground">Nothing anchored to what is showing.</Text> : null}
      {recorded ? null : about.map(anchor => <AnchorCard key={anchor.id} anchor={anchor} named={several} />)}
      {hidden.length ? (
        <Pressable onPress={() => setOthers(open => !open)} hitSlop={6} className="self-start active:opacity-60">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {others ? 'Hide' : `${hidden.length} more`} anchored elsewhere
          </Text>
        </Pressable>
      ) : null}
      {others
        ? hidden.map(({anchor, why}) => (
            <Text key={anchor.id} className="text-xs text-muted-foreground">
              {anchor.channelLabel?.label ?? 'Unlabelled'}
              {why ? ` · ${why}` : ''}
            </Text>
          ))
        : null}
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

/** The viewer's Info sheet: what was recorded about the slice on screen. */
export function AnchorSheet({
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
            <Text className="text-xs text-muted-foreground">What was recorded about what is showing; it follows z, t and the layers.</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" className="active:opacity-60">
            <X size={20} color={colors.mutedForeground} />
          </Pressable>
        </View>
        <ScrollView>
          {open && lenses.length ? (
            lenses.map(lens => <LensAnchors key={lens.lensId} {...lens} />)
          ) : (
            <Text className="px-4 py-4 text-xs text-muted-foreground">No image layer is showing.</Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
