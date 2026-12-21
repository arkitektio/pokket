import {Text} from '@/components/ui/text';
import {useGetLensAnchorsQuery, type PanelAnchorFragment} from '@/lib/mikro/api/graphql';
import {useThemeColors} from '@/lib/theme/BrandProvider';
import {X} from 'lucide-react-native';
import * as React from 'react';
import {ActivityIndicator, Modal, Pressable, ScrollView, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {layerCoverage, partitionAnchors, type Coverage} from './anchorView';
import type {ViewerLayer} from './model';
import type {Position} from './plan';

/**
 * What was recorded about what the viewer shows: orkestrator's probe metadata
 * (AnchorMetadata / AnchorSpokes). A dataset's coordinate anchors pin the
 * channel's name, its value spread, the hardware's state to coordinates; this
 * lists the ones about the slice on screen, per lens, and keeps the others one
 * tap away, because "recorded, for another timepoint" is not "never recorded".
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

/** OME metadata is a whole document: its first scalar entries. */
export const omeEntries = (metadata: unknown): [string, string][] =>
  !metadata || typeof metadata !== 'object' || Array.isArray(metadata)
    ? []
    : Object.entries(metadata as Record<string, unknown>)
        .filter(([, value]) => value !== null && value !== undefined && typeof value !== 'object')
        .slice(0, 8)
        .map(([key, value]) => [key, String(value)]);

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

const Instrument = ({title, instrument}: {title: string; instrument?: {name?: string | null; ref: string} | null}) => (
  <View className="flex-row items-baseline justify-between gap-2">
    <Header>{title}</Header>
    {instrument ? <Text className="text-[11px] text-muted-foreground">{instrument.name || instrument.ref}</Text> : null}
  </View>
);

/** One anchor about what is shown: whichever of its parts it carries. */
export function AnchorCard({anchor}: {anchor: PanelAnchorFragment}) {
  const microscope = anchor.microscope?.state;
  const stage = microscope?.stage ? [microscope.stage.x, microscope.stage.y, microscope.stage.z].map(show).filter(Boolean).join(' / ') : null;
  const ome = omeEntries(anchor.omeMetadata?.metadata);
  const rig = anchor.rig?.state;
  const mr = anchor.mr?.state;
  const ct = anchor.ct?.state;
  const empty =
    !anchor.channelLabel &&
    !anchor.valueHistogram &&
    !anchor.microscope &&
    !rig &&
    !mr &&
    !ct &&
    !ome.length &&
    !anchor.phasorCalibrations.length &&
    !anchor.phasorHistograms.length;

  return (
    <View className="gap-1 rounded-xl border border-border bg-background/60 p-3">
      {anchor.channelLabel ? (
        <View className="self-start rounded-full bg-primary/15 px-2.5 py-0.5">
          <Text className="text-xs font-semibold text-foreground">{anchor.channelLabel.label}</Text>
        </View>
      ) : null}
      {anchor.valueHistogram ? <Histogram histogram={anchor.valueHistogram} /> : null}
      {anchor.microscope ? (
        <View className="gap-0.5">
          <Instrument title="Microscope" instrument={anchor.microscope.instrument} />
          <Row label="stage" value={stage || null} />
          <Row label="focus" value={show(microscope?.focus)} />
          <Row label="temperature" value={show(microscope?.temperature)} />
          <Row label="humidity" value={percent(microscope?.humidity)} />
          <Row label="CO₂" value={percent(microscope?.co2)} />
          <Devices devices={microscope?.devices ?? []} />
        </View>
      ) : null}
      {rig ? (
        <View className="gap-0.5">
          <Instrument title="Rig" instrument={anchor.rig?.instrument} />
          <Row label="mode" value={show(rig.mode)} />
          <Row label="holding potential" value={show(rig.holdingPotential)} />
          <Row label="holding current" value={show(rig.holdingCurrent)} />
          <Row label="series resistance" value={show(rig.seriesResistance)} />
          <Row label="capacitance" value={show(rig.membraneCapacitance)} />
          <Row label="temperature" value={show(rig.temperature)} />
          <Devices devices={rig.devices} />
        </View>
      ) : null}
      {mr ? (
        <View className="gap-0.5">
          <Instrument title="MR" instrument={anchor.mr?.instrument} />
          <Row label="field" value={show(mr.fieldStrength)} />
          <Row label="sequence" value={show(mr.sequenceName)} />
          <Row label="TR" value={show(mr.repetitionTime)} />
          <Row label="TE" value={show(mr.echoTime)} />
          <Row label="TI" value={show(mr.inversionTime)} />
          <Row label="flip angle" value={show(mr.flipAngle)} />
          <Devices devices={mr.devices} />
        </View>
      ) : null}
      {ct ? (
        <View className="gap-0.5">
          <Instrument title="CT" instrument={anchor.ct?.instrument} />
          <Row label="tube voltage" value={show(ct.tubeVoltage)} />
          <Row label="tube current" value={show(ct.tubeCurrent)} />
          <Row label="exposure" value={show(ct.exposureTime)} />
          <Row label="slice" value={show(ct.sliceThickness)} />
          <Row label="kernel" value={show(ct.convolutionKernel)} />
          <Devices devices={ct.devices} />
        </View>
      ) : null}
      {ome.length ? (
        <View className="gap-0.5">
          <Header>OME</Header>
          {ome.map(([key, value]) => (
            <Row key={key} label={key} value={value} />
          ))}
        </View>
      ) : null}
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

/** One lens: its anchors about what is shown, and how many are about something else. */
function LensAnchors({lensId, name, coverages}: {lensId: string; name: string; coverages: readonly Coverage[]}) {
  const colors = useThemeColors();
  const [others, setOthers] = React.useState(false);
  const {data, loading, error} = useGetLensAnchorsQuery({variables: {id: lensId}, fetchPolicy: 'cache-first'});
  const anchors = data?.lens.activeAnchors;
  const {active, hidden} = React.useMemo(() => partitionAnchors(anchors ?? [], coverages), [anchors, coverages]);

  return (
    <View className="gap-2 px-4 pt-4">
      <Text className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" numberOfLines={1}>
        {name}
      </Text>
      {loading && !anchors ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text className="text-xs text-destructive">{error.message}</Text> : null}
      {anchors && !anchors.length ? <Text className="text-xs text-muted-foreground">Nothing was recorded for this dataset.</Text> : null}
      {anchors?.length && !active.length ? <Text className="text-xs text-muted-foreground">Nothing anchored to what is showing.</Text> : null}
      {active.map(anchor => (
        <AnchorCard key={anchor.id} anchor={anchor} />
      ))}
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
