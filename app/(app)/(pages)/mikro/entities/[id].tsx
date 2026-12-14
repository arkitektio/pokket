import { DetailPage } from '@/components/mikro/Detail';
import { Fact, FactsCard, Heading, Section, SectionTitle } from '@/components/mikro/Facts';
import { MikroRow } from '@/components/mikro/MikroRow';
import { describeEntity, KIND_CATEGORY_LABEL, MIKRO_ICONS } from '@/components/mikro/rows';
import { GetEntityDocument, type GetEntityQuery, type ListEntityEventFragment } from '@/lib/mikro/api/graphql';
import { dayLabel, humanize, mikroRoute } from '@/lib/mikro/format';

type Entity = NonNullable<GetEntityQuery['entity']>;

/** What it is part of, outermost first. */
const trail = (entity: Entity): { id: string; name: string }[] => {
  const out: { id: string; name: string }[] = [];
  let at: { id: string; name: string; partOf?: unknown } | null | undefined = entity.partOf;
  while (at) {
    out.unshift({ id: at.id, name: at.name });
    at = at.partOf as typeof at;
  }
  return out;
};

/** An attribute's value as text: lists joined, the rest as written. */
const valueText = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

type Step = { id: string; event: ListEntityEventFragment; role: string | null };

/** What happened to it and what measured it, oldest first: orkestrator's timeline, read as a story. */
const timeline = (entity: Entity): Step[] => {
  const steps = new Map<string, Step>();
  for (const entry of entity.history) steps.set(entry.event.id, { id: entry.id, event: entry.event, role: entry.role });
  for (const event of entity.measurements) if (!steps.has(event.id)) steps.set(event.id, { id: event.id, event, role: 'measured' });
  const at = (step: Step) => step.event.start ?? step.event.createdAt;
  return [...steps.values()].sort((p, q) => at(p).localeCompare(at(q)));
};

/** One thing in the world: what kind, what it is part of, its attributes, what happened to it, its parts. */
export default function EntityScreen() {
  return (
    <DetailPage
      document={GetEntityDocument}
      pick={(data: GetEntityQuery) => data.entity}
      title={(entity) => entity.name}
      what="entity"
    >
      {(entity) => {
        const ancestors = trail(entity);
        const attributes = entity.kind.attributes
          .map((parameter) => ({ parameter, value: valueText((entity.attributes as Record<string, unknown> | null)?.[parameter.key]) }))
          .filter((row) => row.value !== null);
        const steps = timeline(entity);
        return (
          <>
            <Heading
              title={entity.name}
              detail={[entity.kind.label, KIND_CATEGORY_LABEL[entity.kind.category], entity.partOf ? `part of ${entity.partOf.name}` : null]
                .filter(Boolean)
                .join(' · ')}
            />
            <MikroRow href={mikroRoute.entityKind(entity.kind.id)} icon={MIKRO_ICONS.entityKind} title={entity.kind.label} detail="Its kind" />
            <FactsCard>
              <Fact label="Reference" value={entity.reference} />
              <Fact label="Part of" value={ancestors.map((a) => a.name).join(' › ') || null} />
              <Fact
                label="Recorded"
                value={[dayLabel(entity.createdAt), entity.creator?.preferredUsername ? `by ${entity.creator.preferredUsername}` : null]
                  .filter(Boolean)
                  .join(' ')}
              />
            </FactsCard>
            {attributes.length ? (
              <>
                <SectionTitle title="Attributes" />
                <FactsCard>
                  {attributes.map(({ parameter, value }) => (
                    <Fact
                      key={parameter.key}
                      label={parameter.label || humanize(parameter.key)}
                      value={parameter.unit ? `${value} ${parameter.unit}` : value}
                    />
                  ))}
                </FactsCard>
              </>
            ) : null}
            {steps.length ? (
              <>
                <SectionTitle title="Timeline" />
                <FactsCard>
                  {steps.map((step) => (
                    <Fact
                      key={step.id}
                      label={dayLabel(step.event.start ?? step.event.createdAt)}
                      value={[step.event.name || step.event.protocol?.name || humanize(step.event.category), step.role]
                        .filter(Boolean)
                        .join(' · ')}
                    />
                  ))}
                </FactsCard>
              </>
            ) : null}
            <Section
              title="Part of"
              items={ancestors}
              render={(ancestor) => (
                <MikroRow key={ancestor.id} href={mikroRoute.entity(ancestor.id)} icon={MIKRO_ICONS.entity} title={ancestor.name} />
              )}
            />
            <Section title="Parts" items={entity.parts} render={(part) => <MikroRow key={part.id} {...describeEntity(part)} />} />
          </>
        );
      }}
    </DetailPage>
  );
}
