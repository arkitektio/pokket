import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { MIKRO_ICONS, describeLens, describeScene } from '@/components/mikro/rows';
import { SnapshotImage } from '@/components/mikro/SnapshotImage';
import { VisualizeBackdrop } from '@/components/mikro/VisualizeBackdrop';
import { GetArrayDatasetDocument, type GetArrayDatasetQuery } from '@/lib/mikro/api/graphql';
import { humanize, mikroRoute, shapeLabel } from '@/lib/mikro/format';
import { SceneView } from '@/lib/mikro/viewer/SceneView';
import { usePageContext } from '@/lib/pageContext';
import { GitFork } from 'lucide-react-native';
import { useWindowDimensions, View } from 'react-native';

type Dataset = NonNullable<GetArrayDatasetQuery['arrayDataset']>;

/** The scene a dataset opens on, as orkestrator: its default, else its first. */
const sceneOf = (dataset: Dataset) => dataset.defaultScene?.id ?? dataset.scenes[0]?.id ?? null;

const Snapshot = ({ dataset }: { dataset: Dataset }) => (
  <View className="px-4 pt-4">
    <SnapshotImage snapshot={dataset.latestSnapshot} icon={MIKRO_ICONS.arrayDataset} width="100%" height={220} />
  </View>
);

/** Its scene, front and center, above the facts: the scroll view would fight the scene's gestures. */
function Hero({ dataset }: { dataset: Dataset }) {
  const { height } = useWindowDimensions();
  const scene = sceneOf(dataset);
  if (!scene) return null;
  return (
    <View style={{ height: Math.round(height * 0.5) }} className="border-b border-border">
      <SceneView id={scene} compact placeholder={<Snapshot dataset={dataset} />} />
    </View>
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

/** A dataset: its scene (or a way to make one), what it is, and the lenses and scenes made of it. */
export default function ArrayDatasetScreen() {
  return (
    <DetailPage
      document={GetArrayDatasetDocument}
      pick={(data: GetArrayDatasetQuery) => data.arrayDataset}
      title={(dataset) => dataset.name}
      what="dataset"
      hero={(dataset) => <Hero dataset={dataset} />}
    >
      {(dataset) => (
        <>
          <DatasetContext dataset={dataset} />
          {sceneOf(dataset) ? (
            <MikroRow
              href={mikroRoute.sceneViewer(sceneOf(dataset)!)}
              icon={MIKRO_ICONS.scene}
              title="Open full screen"
              detail="With notes on what is not drawn"
            />
          ) : (
            // In no scene yet: orkestrator's backdrop, with its Visualize button.
            <VisualizeBackdrop
              lens={dataset.fullLens?.id}
              title={dataset.name}
              detail={shapeLabel(dataset.shape, dataset.axisNames)}
            />
          )}
          <Heading title={dataset.name} detail={dataset.description} />
          <FactsCard>
            <Fact label="Kind" value={dataset.spec.map(humanize).join(', ')} />
            <Fact label="Shape" value={shapeLabel(dataset.shape, dataset.axisNames)} />
            <Fact label="Resolution levels" value={dataset.multiscale ? 'Multiscale' : 'Single'} />
            <Fact
              label="Origin"
              value={
                dataset.derivedFrom.length
                  ? `Derived (${[...new Set(dataset.derivedFrom.map((step) => humanize(step.kind)))].join(', ')})`
                  : 'Acquired'
              }
            />
          </FactsCard>
          <Section
            title="In folder"
            items={dataset.folder ? [dataset.folder] : []}
            render={(folder) => (
              <MikroRow key={folder.id} href={mikroRoute.folder(folder.id)} icon={MIKRO_ICONS.folder} title={folder.name} />
            )}
          />
          <Section
            title="The whole dataset"
            items={dataset.fullLens ? [dataset.fullLens] : []}
            render={(lens) => (
              <MikroRow key={lens.id} href={mikroRoute.lens(lens.id)} icon={MIKRO_ICONS.lens} title="Whole lens" detail="Everything in this dataset" />
            )}
          />
          <Section title="Lenses" items={dataset.lenses} render={(lens) => <MikroRow key={lens.id} {...describeLens(lens)} />} />
          <Section title="Scenes" items={dataset.scenes} render={(scene) => <MikroRow key={scene.id} {...describeScene(scene)} />} />
        </>
      )}
    </DetailPage>
  );
}
