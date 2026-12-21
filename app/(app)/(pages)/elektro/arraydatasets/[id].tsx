import { ElektroScreen } from '@/components/elektro/states';
import { ELEKTRO_ICONS } from '@/components/elektro/rows';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetElektroArrayDatasetDocument, type GetElektroArrayDatasetQuery } from '@/lib/elektro/api/graphql';
import { elektroRoute, simulationLabel } from '@/lib/elektro/format';
import { useQuery } from '@/lib/elektro/funcs';
import { formatUnit } from '@/lib/elektro/units';
import { dayLabel, humanize, shapeLabel } from '@/lib/mikro/format';

/**
 * A recorded or simulated dataset: what it is, how it was run when it was,
 * and the experiments that draw it. The traces themselves are drawn on the
 * desktop's timeline.
 */
export default function ElektroDatasetScreen() {
  return (
    <DetailPage
      document={GetElektroArrayDatasetDocument}
      query={useQuery}
      screen={ElektroScreen}
      pick={(data: GetElektroArrayDatasetQuery) => data.arrayDataset}
      title={(dataset) => dataset.name}
      what="dataset"
    >
      {(dataset) => (
        <>
          <Heading title={dataset.name} detail={dataset.description} />
          <FactsCard>
            <Fact label="Kind" value={dataset.spec.map(humanize).join(' · ')} />
            <Fact label="Shape" value={shapeLabel(dataset.shape, dataset.axisNames)} />
            <Fact label="Unit" value={formatUnit(dataset.valueUnit)} />
            <Fact label="Folder" value={dataset.folder?.name} />
            <Fact label="Created" value={dayLabel(dataset.createdAt)} />
            <Fact label="By" value={dataset.creator?.preferredUsername ?? dataset.creator?.sub} />
          </FactsCard>
          {dataset.simulation ? (
            <Section
              title="Simulated from"
              items={[dataset.simulation]}
              render={(simulation) => (
                <MikroRow
                  key={simulation.id}
                  href={elektroRoute.neuronModel(simulation.model.id)}
                  icon={ELEKTRO_ICONS.neuronModel}
                  title={simulation.model.name}
                  detail={[simulationLabel(simulation), simulation.engineVersion].filter(Boolean).join(' · ')}
                />
              )}
            />
          ) : null}
          <Section
            title="In experiments"
            items={dataset.experiments}
            render={(experiment) => (
              <MikroRow key={experiment.id} href={elektroRoute.experiment(experiment.id)} icon={ELEKTRO_ICONS.experiment} title={experiment.name} />
            )}
          />
          <Section
            title="From files"
            items={dataset.sourceFiles}
            render={(link) => (
              <MikroRow key={link.id} href={elektroRoute.file(link.file.id)} icon={ELEKTRO_ICONS.file} title={link.file.name} />
            )}
          />
        </>
      )}
    </DetailPage>
  );
}
