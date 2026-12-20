import { DetailPage } from '@/components/mikro/Detail';
import { MikroRow } from '@/components/mikro/MikroRow';
import { MIKRO_ICONS, describeLens, describeScene } from '@/components/mikro/rows';
import { SnapshotImage } from '@/components/mikro/SnapshotImage';
import { VisualizeBackdrop } from '@/components/mikro/VisualizeBackdrop';
import { GetArrayDatasetDocument, type GetArrayDatasetQuery } from '@/lib/mikro/api/graphql';
import { compactCount, humanize, mikroRoute, shapeLabel, spatialShape } from '@/lib/mikro/format';
import { SceneView } from '@/lib/mikro/viewer/SceneView';
import { usePageContext } from '@/lib/pageContext';
import { Text } from '@/components/ui/text';
import { showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { GitFork, Maximize2 } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

type Dataset = NonNullable<GetArrayDatasetQuery['arrayDataset']>;

/** The scene a dataset opens on, as orkestrator: its default, else its first. */
const sceneOf = (dataset: Dataset) => dataset.defaultScene?.id ?? dataset.scenes[0]?.id ?? null;

const Snapshot = ({ dataset }: { dataset: Dataset }) => (
  <View className="px-4 pt-4">
    <SnapshotImage snapshot={dataset.latestSnapshot} icon={MIKRO_ICONS.arrayDataset} width="100%" height={220} />
  </View>
);

/**
 * Its scene, edge to edge above everything (the scroll view would fight the
 * scene's gestures), with full screen at hand.
 */
function Hero({ dataset }: { dataset: Dataset }) {
  const { height } = useWindowDimensions();
  const colors = useThemeColors();
  const scene = sceneOf(dataset);
  if (!scene) return null;
  return (
    <View style={{ height: Math.round(height * 0.52) }} className="bg-black">
      <SceneView id={scene} compact placeholder={<Snapshot dataset={dataset} />} />
      <View pointerEvents="box-none" className="absolute right-3 top-3">
        <Pressable
          onPress={() => showPage(mikroRoute.sceneViewer(scene))}
          accessibilityRole="button"
          accessibilityLabel="Open full screen"
          hitSlop={6}
          className="h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-black/60 active:opacity-70"
        >
          <Maximize2 size={16} color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

/** One fact as a tile: what it is, its value large, a line under it. A link wears the brand. */
function Tile({ label, value, detail, href }: { label: string; value: string; detail?: string; href?: string }) {
  const body = (
    <>
      <Text className={`text-xs ${href ? 'text-primary' : 'text-muted-foreground'}`}>{label}</Text>
      <Text numberOfLines={1} className="mt-1 text-[17px] font-bold text-foreground">
        {value}
      </Text>
      {detail ? (
        <Text numberOfLines={1} className={`mt-0.5 text-xs ${href ? 'text-primary' : 'text-muted-foreground'}`}>
          {detail}
        </Text>
      ) : null}
    </>
  );
  const box = 'min-w-0 flex-1 rounded-[18px] border p-3.5';
  return href ? (
    <Pressable onPress={() => showPage(href)} accessibilityRole="link" className={`${box} border-primary/40 bg-primary/10 active:opacity-80`}>
      {body}
    </Pressable>
  ) : (
    <View className={`${box} border-border bg-card`}>{body}</View>
  );
}

type Tab = 'overview' | 'lenses' | 'scenes' | 'lineage';

/** The tabs under the title: one part of the dataset at a time, its count beside it. */
function Tabs({ tab, onTab, counts }: { tab: Tab; onTab: (tab: Tab) => void; counts: Record<Tab, number | null> }) {
  const TABS: [Tab, string][] = [
    ['overview', 'Overview'],
    ['lenses', 'Lenses'],
    ['scenes', 'Scenes'],
    ['lineage', 'Lineage'],
  ];
  return (
    <View accessibilityRole="tablist" className="mx-3 mt-4 flex-row gap-1 rounded-2xl border border-border bg-card p-1">
      {TABS.map(([key, label]) => {
        const on = key === tab;
        const count = counts[key];
        return (
          <Pressable
            key={key}
            onPress={() => onTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            className={`h-9 flex-1 items-center justify-center rounded-xl ${on ? 'bg-primary/15' : ''}`}
          >
            <Text numberOfLines={1} className={`text-[13px] font-semibold ${on ? 'text-foreground' : 'text-muted-foreground'}`}>
              {count != null ? `${label} ${count}` : label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const derivedRoute = (dataset: Dataset) =>
  `/mikro/arraydatasets?derivedFrom=${dataset.id}&fromLabel=${encodeURIComponent(dataset.name)}`;

const originOf = (dataset: Dataset) =>
  dataset.derivedFrom.length
    ? { value: 'Derived', detail: [...new Set(dataset.derivedFrom.map((step) => humanize(step.kind)))].join(', ') }
    : { value: 'Acquired', detail: 'Start of its lineage' };

function Overview({ dataset }: { dataset: Dataset }) {
  const shape = spatialShape(dataset.shape, dataset.axisNames);
  const voxels = (dataset.shape ?? []).reduce((a, b) => a * b, 1);
  const origin = originOf(dataset);
  const derived = dataset.derivedDatasets.length;
  return (
    <>
      {dataset.description ? <Text className="mx-5 mt-4 text-sm leading-5 text-muted-foreground">{dataset.description}</Text> : null}
      <View className="mx-3 mt-4 gap-2">
        <View className="flex-row gap-2">
          <Tile label="Shape" value={shape.main || '—'} detail={shape.detail} />
          <Tile label="Size" value={`${compactCount(voxels)} voxels`} detail={dataset.multiscale ? 'Multiscale' : 'Single resolution'} />
        </View>
        <View className="flex-row gap-2">
          <Tile label="Origin" value={origin.value} detail={origin.detail} />
          {derived ? (
            <Tile label="Made into" value={`${derived} ${derived === 1 ? 'dataset' : 'datasets'}`} detail="Show derived ›" href={derivedRoute(dataset)} />
          ) : (
            <Tile label="Made into" value="Nothing yet" detail="Computed from it" />
          )}
        </View>
      </View>
      <View className="mt-3">
        {dataset.folder ? (
          <MikroRow href={mikroRoute.folder(dataset.folder.id)} icon={MIKRO_ICONS.folder} title={dataset.folder.name} detail="The folder it is in" />
        ) : null}
        {dataset.fullLens ? (
          <MikroRow href={mikroRoute.lens(dataset.fullLens.id)} icon={MIKRO_ICONS.lens} title="Whole lens" detail="Everything in this dataset" />
        ) : null}
      </View>
    </>
  );
}

const Empty = ({ text }: { text: string }) => <Text className="mx-5 mt-5 text-sm text-muted-foreground">{text}</Text>;

function Lineage({ dataset }: { dataset: Dataset }) {
  const origin = originOf(dataset);
  const derived = dataset.derivedDatasets.length;
  return (
    <View className="mt-3">
      <View className="mx-3 mb-2 flex-row">
        <Tile label="Made from" value={origin.value} detail={origin.detail} />
      </View>
      {derived ? (
        <MikroRow href={derivedRoute(dataset)} icon={GitFork} title={`Made into ${derived}`} detail="What was computed from it" />
      ) : (
        <Empty text="Nothing has been computed from it yet." />
      )}
    </View>
  );
}

/** A dataset: its scene edge to edge, its name, then one tab of it at a time. */
function DatasetBody({ dataset }: { dataset: Dataset }) {
  const [tab, setTab] = React.useState<Tab>('overview');
  const origin = originOf(dataset);
  const eyebrow = [dataset.spec.map(humanize).join(', '), origin.value, dataset.multiscale ? 'Multiscale' : null].filter(Boolean).join(' · ');
  return (
    <>
      <DatasetContext dataset={dataset} />
      {sceneOf(dataset) ? null : (
        // In no scene yet: orkestrator's backdrop, with its Visualize button.
        <VisualizeBackdrop lens={dataset.fullLens?.id} title={dataset.name} detail={shapeLabel(dataset.shape, dataset.axisNames)} />
      )}
      <View className="px-5 pt-4">
        <Text className="text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</Text>
        <Text className="mt-1 text-[30px] font-bold leading-9 text-foreground">{dataset.name}</Text>
      </View>
      <Tabs tab={tab} onTab={setTab} counts={{ overview: null, lenses: dataset.lenses.length, scenes: dataset.scenes.length, lineage: null }} />
      {tab === 'overview' ? <Overview dataset={dataset} /> : null}
      {tab === 'lenses' ? (
        dataset.lenses.length ? (
          <View className="mt-3">{dataset.lenses.map((lens) => <MikroRow key={lens.id} {...describeLens(lens)} />)}</View>
        ) : (
          <Empty text="No lens of it yet." />
        )
      ) : null}
      {tab === 'scenes' ? (
        dataset.scenes.length ? (
          <View className="mt-3">{dataset.scenes.map((scene) => <MikroRow key={scene.id} {...describeScene(scene)} />)}</View>
        ) : (
          <Empty text="In no scene yet." />
        )
      ) : null}
      {tab === 'lineage' ? <Lineage dataset={dataset} /> : null}
    </>
  );
}

/** What search offers on a dataset: what was computed from it first, then the ways around it. */
function DatasetContext({ dataset }: { dataset: Dataset }) {
  const scene = sceneOf(dataset);
  const derived = dataset.derivedDatasets.length;
  usePageContext({
    kind: 'Dataset',
    title: dataset.name,
    actions: [
      ...(derived
        ? [
            {
              key: 'derived',
              label: 'Show derived',
              description: `${derived} computed from it`,
              icon: GitFork,
              route: `/mikro/arraydatasets?derivedFrom=${dataset.id}&fromLabel=${encodeURIComponent(dataset.name)}`,
            },
          ]
        : []),
      ...(scene ? [{ key: 'view', label: 'Open full screen', description: 'Its scene', icon: MIKRO_ICONS.scene, route: mikroRoute.sceneViewer(scene) }] : []),
      ...(dataset.fullLens ? [{ key: 'lens', label: 'Whole lens', description: 'Everything in it', icon: MIKRO_ICONS.lens, route: mikroRoute.lens(dataset.fullLens.id) }] : []),
      ...(dataset.folder ? [{ key: 'folder', label: dataset.folder.name, description: 'The folder it is in', icon: MIKRO_ICONS.folder, route: mikroRoute.folder(dataset.folder.id) }] : []),
      ...dataset.scenes.slice(0, 3).map((s) => ({ key: `scene:${s.id}`, label: s.name || 'Scene', description: 'A scene of it', icon: MIKRO_ICONS.scene, route: mikroRoute.scene(s.id) })),
    ],
  });
  return null;
}

/** A dataset, immersive: its scene edge to edge, its name, and its parts in tabs. */
export default function ArrayDatasetScreen() {
  return (
    <DetailPage
      document={GetArrayDatasetDocument}
      pick={(data: GetArrayDatasetQuery) => data.arrayDataset}
      title={(dataset) => dataset.name}
      what="dataset"
      hero={(dataset) => <Hero dataset={dataset} />}
    >
      {(dataset) => <DatasetBody dataset={dataset} />}
    </DetailPage>
  );
}
