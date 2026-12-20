import { DetailPage } from '@/components/mikro/Detail';
import { KindBehaviours } from '@/components/mikro/knowledge/Behaviours';
import { NewEntitySheet } from '@/components/mikro/knowledge/NewEntitySheet';
import { useDockAction } from '@/lib/dock';
import { CardList, FactRow, Heading, KnowledgeHeader, LinkPill, Stats, Tag } from '@/components/mikro/knowledge/Pieces';
import { Text } from '@/components/ui/text';
import {
  type EntityOrder,
  type EntityParameterFragment,
  GetEntityKindDocument,
  type GetEntityKindQuery,
  type KindEntityRowFragment,
  Ordering,
  useGetKindEntitiesQuery,
} from '@/lib/mikro/api/graphql';
import { dayLabel, humanize, mikroRoute } from '@/lib/mikro/format';
import { attributeText, CATEGORY_LABEL } from '@/lib/mikro/knowledge';
import { showDetail, showPage } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ArrowDown, ChevronRight, List, Plus, Tags } from 'lucide-react-native';
import { usePageContext } from '@/lib/pageContext';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';

type Kind = NonNullable<GetEntityKindQuery['entityKind']>;

/** How many rows the table shows; the rest are on the entities page. */
const ROWS = 25;
const NAME_WIDTH = 120;
const COLUMN_WIDTH = 110;

type Sort = 'newest' | 'name';
const SORTS: Record<Sort, { label: string; ordering: EntityOrder[] }> = {
  newest: { label: 'Newest', ordering: [{ createdAt: Ordering.Desc }] },
  name: { label: 'Name', ordering: [{ name: Ordering.Asc }] },
};

/** An attribute's type in words: "Number · days". */
const typeLine = (parameter: EntityParameterFragment) => [humanize(parameter.type), parameter.unit].filter(Boolean).join(' · ');

/**
 * The kind's things as a table (orkestrator's `KindEntityTable`, read only on
 * the phone): a column per attribute it records, sideways when they do not
 * fit; a row opens the thing.
 */
function KindTable({ kind }: { kind: Kind }) {
  const colors = useThemeColors();
  const [sort, setSort] = React.useState<Sort>('newest');
  const { data, loading } = useGetKindEntitiesQuery({
    variables: { filters: { kind: kind.id }, ordering: SORTS[sort].ordering, pagination: { limit: ROWS } },
    fetchPolicy: 'cache-and-network',
  });
  const rows: KindEntityRowFragment[] = data?.entities ?? [];
  const columns = kind.attributes;

  return (
    <>
      <Heading
        title={`${kind.label} · ${kind.entityCount}`}
        note={
          <Pressable hitSlop={8} onPress={() => setSort(sort === 'newest' ? 'name' : 'newest')} className="flex-row items-center gap-1">
            <Text className="text-xs font-medium text-primary">By {SORTS[sort].label.toLowerCase()}</Text>
            <ArrowDown size={12} color={colors.primary} />
          </Pressable>
        }
      />
      {rows.length ? (
        <View className="mx-4 overflow-hidden rounded-2xl border border-border bg-card">
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View className="flex-row bg-muted/50 px-3 py-2">
                <Text style={{ width: NAME_WIDTH }} className="text-[11px] text-muted-foreground">
                  Name
                </Text>
                {columns.map((column) => (
                  <Text key={column.key} numberOfLines={1} style={{ width: COLUMN_WIDTH }} className="text-[11px] text-muted-foreground">
                    {column.label || humanize(column.key)}
                    {column.unit ? ` (${column.unit})` : ''}
                  </Text>
                ))}
                {columns.length ? null : (
                  <Text style={{ width: COLUMN_WIDTH }} className="text-[11px] text-muted-foreground">
                    Recorded
                  </Text>
                )}
              </View>
              {rows.map((row) => {
                const values = (row.attributes ?? {}) as Record<string, unknown>;
                return (
                  <Pressable
                    key={row.id}
                    onPress={() => showDetail(mikroRoute.entity(row.id))}
                    className="flex-row items-center border-t border-border px-3 py-3 active:bg-muted"
                  >
                    <Text numberOfLines={1} style={{ width: NAME_WIDTH }} className="text-[13px] font-semibold text-foreground">
                      {row.name}
                    </Text>
                    {columns.map((column) => (
                      <Text key={column.key} numberOfLines={1} style={{ width: COLUMN_WIDTH }} className="text-[13px] text-foreground">
                        {attributeText(values[column.key]) ?? '–'}
                      </Text>
                    ))}
                    {columns.length ? null : (
                      <Text style={{ width: COLUMN_WIDTH }} className="text-[13px] text-muted-foreground">
                        {dayLabel(row.createdAt)}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : (
        <Text className="px-4 text-sm text-muted-foreground">{loading ? 'Loading…' : `No ${kind.label.toLowerCase()} recorded yet.`}</Text>
      )}
      {kind.entityCount > rows.length && rows.length ? (
        <Pressable
          onPress={() => showPage(`/mikro/entities?kind=${kind.id}&kindLabel=${encodeURIComponent(kind.label)}`)}
          className="mx-4 mt-2 flex-row items-center justify-center gap-1 rounded-xl py-2.5 active:bg-muted"
        >
          <Text className="text-sm font-medium text-primary">All {kind.entityCount}</Text>
          <ChevronRight size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </>
  );
}

/** A kind of thing: what it records about each one, what it may hold, and its things as a table. */
/** What search offers on a kind: its things, and the kinds' list. */
function KindContext({ kind }: { kind: Kind }) {
  const [making, setMaking] = React.useState(false);
  const make = () => setMaking(true);
  useDockAction({ label: 'New', icon: Plus, run: make });
  usePageContext({
    kind: 'Kind',
    title: kind.label,
    actions: [
      { key: 'new', label: `New ${kind.label}`, short: 'New', description: 'Record one more', icon: Plus, run: make },
      {
        key: 'all',
        label: `All ${kind.label}`,
        short: 'All',
        description: `${kind.entityCount} recorded`,
        icon: List,
        route: `/mikro/entities?kind=${kind.id}&kindLabel=${encodeURIComponent(kind.label)}`,
      },
      { key: 'kinds', label: 'Every kind', short: 'Kinds', description: 'Knowledge', icon: Tags, route: '/mikro/entitykinds' },
    ],
  });
  return <NewEntitySheet kind={kind} visible={making} onClose={() => setMaking(false)} />;
}

export default function EntityKindScreen() {
  return (
    <DetailPage
      document={GetEntityKindDocument}
      pick={(data: GetEntityKindQuery) => data.entityKind}
      title={(kind) => kind.label}
      what="kind"
    >
      {(kind) => (
        <View className="pb-10">
          <KindContext kind={kind} />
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
          <KindTable kind={kind} />
          <Text className="px-4 pt-4 text-[11px] text-muted-foreground">Made {dayLabel(kind.createdAt)}</Text>
        </View>
      )}
    </DetailPage>
  );
}
