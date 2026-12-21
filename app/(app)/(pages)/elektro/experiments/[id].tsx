import { ElektroScreen } from '@/components/elektro/states';
import { Line } from '@/components/elektro/Line';
import { ELEKTRO_ICONS } from '@/components/elektro/rows';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetElektroExperimentDocument, type ExperimentLayerLineFragment, type GetElektroExperimentQuery } from '@/lib/elektro/api/graphql';
import { countLabel, elektroRoute } from '@/lib/elektro/format';
import { useQuery } from '@/lib/elektro/funcs';
import { dayLabel, humanize } from '@/lib/mikro/format';

/** A layer's name, or what it is when it has none: `Trace 2`. */
const layerTitle = (layer: ExperimentLayerLineFragment, index: number) => layer.name || `${humanize(layer.kind)} ${index + 1}`;

function LayerRow({ layer, index }: { layer: ExperimentLayerLineFragment; index: number }) {
  const detail = [humanize(layer.kind), layer.visible ? '' : 'Hidden'].filter(Boolean).join(' · ');
  if (layer.__typename === 'TraceLayer') {
    const dataset = layer.lens.dataset;
    const channel = layer.channelIndex != null ? ` · channel ${layer.channelIndex}` : '';
    return (
      <MikroRow
        href={elektroRoute.arrayDataset(dataset.id)}
        icon={ELEKTRO_ICONS.arrayDataset}
        title={layerTitle(layer, index)}
        detail={`${detail} · ${dataset.name}${channel}`}
      />
    );
  }
  return <Line title={layerTitle(layer, index)} detail={detail} />;
}

/**
 * An experiment: its layers — traces, spike rasters, event tables,
 * annotations — top to bottom, as orkestrator lays them on one timeline. The
 * timeline itself is drawn on the desktop; a trace opens its dataset.
 */
export default function ExperimentScreen() {
  return (
    <DetailPage
      document={GetElektroExperimentDocument}
      query={useQuery}
      screen={ElektroScreen}
      pick={(data: GetElektroExperimentQuery) => data.experiment}
      title={(experiment) => experiment.name}
      what="experiment"
    >
      {(experiment) => {
        const layers = [...experiment.layers].sort((a, b) => a.order - b.order);
        return (
          <>
            <Heading title={experiment.name} detail={experiment.description} />
            <FactsCard>
              <Fact label="Layers" value={countLabel(layers.length, 'layer')} />
              <Fact label="Timeline" value={experiment.world?.name} />
              <Fact label="Pinned" value={experiment.pinned ? 'Yes' : null} />
              <Fact label="Created" value={dayLabel(experiment.createdAt)} />
              <Fact label="By" value={experiment.creator?.preferredUsername ?? experiment.creator?.sub} />
            </FactsCard>
            <Section
              title="Layers"
              items={layers}
              render={(layer) => <LayerRow key={layer.id} layer={layer} index={layers.indexOf(layer)} />}
            />
          </>
        );
      }}
    </DetailPage>
  );
}
