import { ElektroScreen } from '@/components/elektro/states';
import { Line } from '@/components/elektro/Line';
import { ELEKTRO_ICONS } from '@/components/elektro/rows';
import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { GetMechanismDocument, type GetMechanismQuery } from '@/lib/elektro/api/graphql';
import { elektroRoute } from '@/lib/elektro/format';
import { useQuery } from '@/lib/elektro/funcs';
import { formatMagnitude, formatUnit } from '@/lib/elektro/units';
import { dayLabel } from '@/lib/mikro/format';

/**
 * A channel mechanism: its parameters with their defaults, its states and
 * the ions it touches, and the models that pin it. Its equations and
 * behaviour plots are the desktop's.
 */
export default function MechanismScreen() {
  return (
    <DetailPage
      document={GetMechanismDocument}
      query={useQuery}
      screen={ElektroScreen}
      pick={(data: GetMechanismQuery) => data.mechanism}
      title={(mechanism) => mechanism.name}
      what="mechanism"
    >
      {(mechanism) => (
        <>
          <Heading title={mechanism.name} detail={mechanism.description} />
          <FactsCard>
            <Fact label="States" value={mechanism.states.join(', ')} />
            <Fact label="Exposes" value={mechanism.exposures.join(', ')} />
            <Fact label="Converter" value={mechanism.converter} />
            <Fact label="Hash" value={mechanism.hash.slice(0, 12)} />
            <Fact label="Created" value={dayLabel(mechanism.createdAt)} />
            <Fact label="By" value={mechanism.creator?.preferredUsername ?? mechanism.creator?.sub} />
          </FactsCard>
          <Section
            title="Parameters"
            items={mechanism.parameters}
            render={(param) => (
              <Line
                key={param.name}
                title={param.name}
                detail={param.description}
                value={[formatMagnitude(param.default), formatUnit(param.unit)].filter(Boolean).join(' ')}
              />
            )}
          />
          <Section
            title="Ions"
            items={mechanism.ions}
            render={(ion) => (
              <Line
                key={ion.species}
                title={ion.species}
                detail={[
                  ion.reads.length ? `reads ${ion.reads.join(', ')}` : '',
                  ion.writesCurrent ? 'writes current' : '',
                  ion.concentrationState ? `state ${ion.concentrationState}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={`valence ${ion.valence}`}
              />
            )}
          />
          <Section
            title="Used by"
            items={mechanism.neuronModels}
            render={(model) => (
              <MikroRow key={model.id} href={elektroRoute.neuronModel(model.id)} icon={ELEKTRO_ICONS.neuronModel} title={model.name} />
            )}
          />
        </>
      )}
    </DetailPage>
  );
}
