import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section, SectionTitle } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { describeEntity, describeEntityKind, KIND_CATEGORY_LABEL } from '@/components/mikro/rows';
import {
  GetEntitiesDocument,
  type GetEntitiesQuery,
  GetEntityKindDocument,
  type GetEntityKindQuery,
} from '@/lib/mikro/api/graphql';
import { dayLabel, humanize } from '@/lib/mikro/format';
import { useQuery } from '@/lib/mikro/funcs';

const SHOWN = 50;

/** The newest things of a kind; the rest are on the entities page. */
function OfKind({ kind, count }: { kind: string; count: number }) {
  const { data } = useQuery<GetEntitiesQuery>(GetEntitiesDocument, {
    variables: { filters: { kind }, pagination: { limit: SHOWN }, ordering: [{ createdAt: 'DESC' }] },
  });
  return (
    <Section
      title={count > SHOWN ? `Entities (newest ${SHOWN} of ${count})` : 'Entities'}
      items={data?.entities}
      render={(entity) => <MikroRow key={entity.id} {...describeEntity(entity)} />}
    />
  );
}

/** A kind of thing: what it records about each one, its named parts, what it may hold, and its things. */
export default function EntityKindScreen() {
  return (
    <DetailPage
      document={GetEntityKindDocument}
      pick={(data: GetEntityKindQuery) => data.entityKind}
      title={(kind) => kind.label}
      what="kind"
    >
      {(kind) => (
        <>
          <Heading title={kind.label} detail={kind.description} />
          <FactsCard>
            <Fact label="Key" value={kind.key} />
            <Fact label="Category" value={KIND_CATEGORY_LABEL[kind.category] ?? humanize(kind.category)} />
            <Fact label="Entities" value={String(kind.entityCount)} />
            <Fact label="Created" value={dayLabel(kind.createdAt)} />
          </FactsCard>
          {kind.attributes.length ? (
            <>
              <SectionTitle title="Attributes" />
              <FactsCard>
                {kind.attributes.map((parameter) => (
                  <Fact
                    key={parameter.key}
                    label={parameter.label || humanize(parameter.key)}
                    value={[humanize(parameter.type), parameter.unit].filter(Boolean).join(' · ')}
                  />
                ))}
              </FactsCard>
            </>
          ) : null}
          {kind.features.length ? (
            <>
              <SectionTitle title="Features" />
              <FactsCard>
                {kind.features.map((feature) => (
                  <Fact key={feature.key} label={feature.label || feature.key} value={feature.key} />
                ))}
              </FactsCard>
            </>
          ) : null}
          <Section title="May contain" items={kind.contains} render={(inner) => <MikroRow key={inner.id} {...describeEntityKind(inner)} />} />
          <OfKind kind={kind.id} count={kind.entityCount} />
        </>
      )}
    </DetailPage>
  );
}
