import { DetailPage } from '@/components/mikro/Detail';
import { KindBehaviours } from '@/components/mikro/knowledge/Behaviours';
import { CardList, FactRow, Heading, KnowledgeHeader, LinkPill, Stats, Tag } from '@/components/mikro/knowledge/Pieces';
import { Text } from '@/components/ui/text';
import { type EntityParameterFragment, GetEntityKindDocument, type GetEntityKindQuery } from '@/lib/mikro/api/graphql';
import { dayLabel, humanize, mikroRoute } from '@/lib/mikro/format';
import { CATEGORY_LABEL } from '@/lib/mikro/knowledge';
import { Table2 } from 'lucide-react-native';
import { usePageContext } from '@/lib/pageContext';
import * as React from 'react';
import { View } from 'react-native';

type Kind = NonNullable<GetEntityKindQuery['entityKind']>;

/** An attribute's type in words: "Number · days". */
const typeLine = (parameter: EntityParameterFragment) => [humanize(parameter.type), parameter.unit].filter(Boolean).join(' · ');

/** What search offers on a kind's schema: back to its things. */
function SchemaContext({ kind }: { kind: Kind }) {
  usePageContext({
    kind: 'Schema',
    title: kind.label,
    actions: [{ key: 'things', label: `${kind.label} · ${kind.entityCount}`, description: 'Its things, as a table', icon: Table2, route: mikroRoute.entityKind(kind.id) }],
  });
  return null;
}

/**
 * A kind's schema: what it records about each of its things (attributes and
 * their types), what it does (behaviours), what it may hold, its features.
 * Its things themselves are the kind's own page, as a table.
 */
export default function EntityKindSchemaScreen() {
  return (
    <DetailPage
      document={GetEntityKindDocument}
      pick={(data: GetEntityKindQuery) => data.entityKind}
      title={(kind) => `${kind.label} schema`}
      what="kind"
    >
      {(kind) => (
        <View className="pb-10">
          <SchemaContext kind={kind} />
          <KnowledgeHeader
            kind={kind}
            title={kind.label}
            chips={
              <>
                <Tag on>{CATEGORY_LABEL[kind.category]}</Tag>
                {kind.key ? <Tag>{kind.key}</Tag> : null}
                {kind.pinned ? <Tag>Pinned</Tag> : null}
              </>
            }
          >
            {kind.description ? <Text className="text-sm text-muted-foreground">{kind.description}</Text> : null}
          </KnowledgeHeader>
          <Stats
            items={[
              [String(kind.entityCount), kind.entityCount === 1 ? 'entity' : 'entities'],
              [String(kind.attributes.length), kind.attributes.length === 1 ? 'attribute' : 'attributes'],
              [String(kind.contains.length), 'may contain'],
            ]}
          />
          <KindBehaviours behaviours={kind.behaviours} />
          {kind.contains.length ? (
            <>
              <Heading title="May contain" />
              <View className="flex-row flex-wrap gap-1.5 px-4">
                {kind.contains.map((inner) => (
                  <LinkPill key={inner.id} href={mikroRoute.entityKind(inner.id)} label={inner.label} kind={inner} />
                ))}
              </View>
            </>
          ) : null}
          {kind.attributes.length ? (
            <>
              <Heading title="Attributes" />
              <CardList>
                {kind.attributes.map((parameter) => (
                  <FactRow key={parameter.key} label={parameter.label || humanize(parameter.key)} value={typeLine(parameter) || '–'} />
                ))}
              </CardList>
            </>
          ) : null}
          {kind.features.length ? (
            <>
              <Heading title="Features" />
              <View className="flex-row flex-wrap gap-1.5 px-4">
                {kind.features.map((feature) => (
                  <Tag key={feature.key}>{feature.label || feature.key}</Tag>
                ))}
              </View>
            </>
          ) : null}
          <Text className="px-4 pt-4 text-[11px] text-muted-foreground">Made {dayLabel(kind.createdAt)}</Text>
        </View>
      )}
    </DetailPage>
  );
}
