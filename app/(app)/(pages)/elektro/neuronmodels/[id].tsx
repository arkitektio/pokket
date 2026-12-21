import { ElektroScreen } from '@/components/elektro/states';
import { Line } from '@/components/elektro/Line';
import { describeElektroDataset, ELEKTRO_ICONS } from '@/components/elektro/rows';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section, SectionTitle } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetNeuronModelDocument, type DetailNeuronModelFragment, type GetNeuronModelQuery } from '@/lib/elektro/api/graphql';
import { changeValue, elektroRoute, modelCounts, quantityText, temperatureText } from '@/lib/elektro/format';
import { useQuery } from '@/lib/elektro/funcs';
import { dayLabel, humanize } from '@/lib/mikro/format';
import * as React from 'react';
import { View } from 'react-native';

/** Its runs: one per clock, each with the datasets timed onto it (a null clock, not yet timed, last). */
function Sessions({ model }: { model: DetailNeuronModelFragment }) {
  const sessions = model.sessions.filter((session) => session.datasets.length);
  if (!sessions.length) return null;
  return (
    <>
      {sessions.map((session, index) => (
        <View key={session.clock?.id ?? `untimed-${index}`}>
          <SectionTitle title={session.clock ? `Run · ${session.clock.name}` : 'Not on a clock yet'} />
          <View className="border-t border-border">
            {session.datasets.map((dataset) => (
              <MikroRow key={dataset.id} {...describeElektroDataset(dataset)} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

/**
 * A neuron model, as orkestrator's Info tab tells it: its globals and parts,
 * the ions and mechanisms it pins, how it differs within its collections, and
 * the runs simulated from it. The morphology and the editor stay on the desktop.
 */
export default function NeuronModelScreen() {
  return (
    <DetailPage
      document={GetNeuronModelDocument}
      query={useQuery}
      screen={ElektroScreen}
      pick={(data: GetNeuronModelQuery) => data.neuronModel}
      title={(model) => model.name}
      what="neuron model"
    >
      {(model) => {
        const { config } = model;
        const counts = modelCounts(config);
        // The pinned mechanisms that have a page: the model's own `mechanisms`, by hash.
        const pages = new Map(model.mechanisms.map((mechanism) => [mechanism.hash, mechanism.id]));
        return (
          <>
            <Heading title={model.name} detail={model.description} />
            <FactsCard>
              <Fact label="Temperature" value={temperatureText(config.temperature)} />
              <Fact label="V init" value={quantityText(config.vInit)} />
              <Fact label="Ra" value={quantityText(config.ra)} />
              <Fact label="Cm" value={quantityText(config.cm)} />
              <Fact label="Label" value={config.label} />
              <Fact label="Cells" value={String(counts.cells)} />
              <Fact label="Sections" value={String(counts.sections)} />
              <Fact label="Compartments" value={String(counts.compartments)} />
              <Fact label="Input ports" value={counts.inputs ? String(counts.inputs) : null} />
              <Fact label="Created" value={dayLabel(model.createdAt)} />
              <Fact label="By" value={model.creator?.preferredUsername ?? model.creator?.sub} />
            </FactsCard>
            <Section
              title="Mechanisms"
              items={config.mechanisms}
              render={(mechanism) => {
                const id = pages.get(mechanism.hash);
                return id ? (
                  <MikroRow key={mechanism.hash} href={elektroRoute.mechanism(id)} icon={ELEKTRO_ICONS.mechanism} title={mechanism.name} />
                ) : (
                  <Line key={mechanism.hash} title={mechanism.name} />
                );
              }}
            />
            <Section
              title="Ions"
              items={config.ions}
              render={(ion) => (
                <Line
                  key={ion.ion}
                  title={ion.ion}
                  detail={[
                    humanize(ion.style),
                    ion.internalConcentration ? `in ${quantityText(ion.internalConcentration)}` : '',
                    ion.externalConcentration ? `out ${quantityText(ion.externalConcentration)}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  value={ion.reversalPotential ? `E ${quantityText(ion.reversalPotential)}` : null}
                />
              )}
            />
            <Section
              title="Parameters"
              items={config.mechanismParams}
              render={(param) => (
                <Line
                  key={`${param.mechanism}.${param.param}`}
                  title={`${param.param}`}
                  detail={[param.mechanism, param.description].filter(Boolean).join(' · ')}
                  value={quantityText(param.value)}
                />
              )}
            />
            <Section
              title="In collections"
              items={model.modelCollections}
              render={(collection) => (
                <MikroRow
                  key={collection.id}
                  href={elektroRoute.modelCollection(collection.id)}
                  icon={ELEKTRO_ICONS.modelCollection}
                  title={collection.name}
                />
              )}
            />
            {model.comparisons.map((comparison) =>
              comparison.changes.length ? (
                <Section
                  key={comparison.collection.id}
                  title={`Differs in ${comparison.collection.name}`}
                  items={comparison.changes}
                  render={(change) => (
                    <Line
                      key={`${change.type}:${change.path.join('.')}`}
                      title={change.path.join('.')}
                      detail={humanize(change.type)}
                      value={`${changeValue(change.valueA)} → ${changeValue(change.valueB)}`}
                    />
                  )}
                />
              ) : null,
            )}
            <Sessions model={model} />
          </>
        );
      }}
    </DetailPage>
  );
}
