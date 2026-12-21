import { CellInput, pickedInSheet, useEntityUpdate, ValueSheet } from '@/components/mikro/knowledge/EntityEditing';
import { DockSpacer } from '@/components/navigation/DockSpacer';
import { SearchField } from '@/components/mikro/knowledge/SearchField';
import { Text } from '@/components/ui/text';
import {
  type EntityOrder,
  type EntityParameterFragment,
  type KindEntityRowFragment,
  Ordering,
  useGetKindEntitiesQuery,
} from '@/lib/mikro/api/graphql';
import { dayLabel, humanize, mikroRoute } from '@/lib/mikro/format';
import { inlineEditable, valueText } from '@/lib/mikro/entityValues';
import { showDetail } from '@/lib/navigation';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ArrowDown, ArrowUp, EyeOff } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

const PAGE = 50;
const NAME_WIDTH = 140;
const COLUMN_WIDTH = 120;
const ROW_HEIGHT = 44;

type Sort = { by: 'name' | 'createdAt'; desc: boolean };

const orderingOf = (sort: Sort): EntityOrder[] =>
  sort.by === 'name' ? [{ name: sort.desc ? Ordering.Desc : Ordering.Asc }] : [{ createdAt: sort.desc ? Ordering.Desc : Ordering.Asc }];

/** The name column: it stays at the left while the attributes scroll under it. */
function NameCell({ scrollX, header, children }: { scrollX: SharedValue<number>; header?: boolean; children: React.ReactNode }) {
  const held = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, scrollX.get()) }] }));
  return (
    <Animated.View
      style={[{ width: NAME_WIDTH, height: header ? 36 : ROW_HEIGHT, zIndex: 2 }, held]}
      className={`justify-center border-r border-border px-3 ${header ? 'bg-muted' : 'bg-background'}`}
    >
      {children}
    </Animated.View>
  );
}

function HeaderCell({ label, width, sort, onPress }: { label: string; width: number; sort?: 'asc' | 'desc' | null; onPress?: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ width }} className="h-9 flex-row items-center gap-1 px-3 active:bg-muted">
      <Text numberOfLines={1} className={`shrink text-[11px] font-semibold uppercase ${sort ? 'text-primary' : 'text-muted-foreground'}`}>
        {label}
      </Text>
      {sort === 'asc' ? <ArrowUp size={11} color={colors.primary} /> : sort === 'desc' ? <ArrowDown size={11} color={colors.primary} /> : null}
    </Pressable>
  );
}

/** One attribute of one row: tap it to set it, in place or from a sheet. */
function AttributeCell({
  row,
  spec,
  editing,
  onEdit,
  onDone,
}: {
  row: KindEntityRowFragment;
  spec: EntityParameterFragment;
  editing: boolean;
  onEdit: () => void;
  onDone: (value: unknown) => void;
}) {
  const colors = useThemeColors();
  const value = ((row.attributes ?? {}) as Record<string, unknown>)[spec.key];
  if (row.withheldAttributes.includes(spec.key)) {
    return (
      <View style={{ width: COLUMN_WIDTH }} className="flex-row items-center gap-1 px-3" accessibilityLabel="Kept from you while you are blind">
        <EyeOff size={11} color={colors.mutedForeground} />
        <Text className="text-[12px] text-muted-foreground">hidden</Text>
      </View>
    );
  }
  const text = (
    <Text numberOfLines={1} className="px-3 text-[13px] tabular-nums text-foreground">
      {valueText(spec, value) ?? '–'}
    </Text>
  );
  // Peaks, stains and kinds are set on the entity's page: a tap opens it, like the rest of the row.
  if (!inlineEditable(spec)) return <View style={{ width: COLUMN_WIDTH }}>{text}</View>;
  if (editing) return <CellInput spec={spec} value={value} width={COLUMN_WIDTH} onDone={onDone} />;
  return (
    <Pressable
      onPress={onEdit}
      accessibilityRole="button"
      accessibilityHint={`Change ${spec.label || humanize(spec.key)}`}
      style={{ width: COLUMN_WIDTH }}
      className="h-full justify-center active:bg-primary/10"
    >
      {text}
    </Pressable>
  );
}

type Editing = { row: KindEntityRowFragment; spec: EntityParameterFragment };

/**
 * A kind's things as the page itself (orkestrator's `KindEntityTable`): a
 * row per thing, a column per attribute it records, the name held at the
 * left as the rest scrolls sideways. Search narrows it, a tap on Name or
 * Recorded sorts by it, more rows load as you scroll, a row opens the thing.
 * A tap on a value sets it (orkestrator's `AttributeCell`): text and numbers
 * in the cell, flags, choices and days from a sheet; it shows at once.
 */
export function KindSheet({ kind, attributes, header }: { kind: string; attributes: readonly EntityParameterFragment[]; header: React.ReactElement }) {
  const colors = useThemeColors();
  const [search, setSearch] = React.useState('');
  const [sort, setSort] = React.useState<Sort>({ by: 'createdAt', desc: true });
  const [more, setMore] = React.useState(true);
  const { data, loading, error, fetchMore, refetch } = useGetKindEntitiesQuery({
    variables: { filters: { kind, ...(search ? { search } : {}) }, ordering: orderingOf(sort), pagination: { limit: PAGE, offset: 0 } },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const rows: KindEntityRowFragment[] = data?.entities ?? [];
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const { save } = useEntityUpdate();
  const startEdit = (row: KindEntityRowFragment, spec: EntityParameterFragment) => setEditing({ row, spec });
  /** One cell is done: saved unless `value` is undefined, and closed unless another cell is open by now. */
  const finishEdit = (row: KindEntityRowFragment, spec: EntityParameterFragment, value: unknown) => {
    setEditing((now) => (now?.row.id === row.id && now.spec.key === spec.key ? null : now));
    if (value !== undefined) void save(row, { [spec.key]: value });
  };
  const inCell = editing && !pickedInSheet(editing.spec) ? editing : null;
  const inSheet = editing && pickedInSheet(editing.spec) ? editing : null;

  const scrollX = useSharedValue(0);
  const onScrollX = useAnimatedScrollHandler((event) => {
    scrollX.set(event.contentOffset.x);
  });

  const width = NAME_WIDTH + Math.max(1, attributes.length) * COLUMN_WIDTH + (attributes.length ? COLUMN_WIDTH : 0);

  const loadMore = () => {
    if (!more || loading || loadingMore || rows.length < PAGE) return;
    setLoadingMore(true);
    fetchMore({
      variables: { pagination: { limit: PAGE, offset: rows.length } },
      updateQuery: (prev, { fetchMoreResult }) => {
        const next = fetchMoreResult?.entities ?? [];
        if (next.length < PAGE) setMore(false);
        return { ...prev, entities: [...(prev.entities ?? []), ...next] };
      },
    })
      .catch(() => setMore(false))
      .finally(() => setLoadingMore(false));
  };

  const changeSort = (by: Sort['by']) => {
    setMore(true);
    setSort((was) => (was.by === by ? { by, desc: !was.desc } : { by, desc: by === 'createdAt' }));
  };
  const changeSearch = React.useCallback((term: string) => {
    setMore(true);
    setSearch(term);
  }, []);

  const arrow = (by: Sort['by']) => (sort.by === by ? (sort.desc ? 'desc' : 'asc') : null);

  return (
    <View className="flex-1">
      {header}
      <SearchField placeholder="Search by name" onSearch={changeSearch} />
      <View className="mt-3 flex-1 border-t border-border">
        <Animated.ScrollView horizontal bounces={false} keyboardShouldPersistTaps="handled" onScroll={onScrollX} scrollEventThrottle={16} showsHorizontalScrollIndicator={false}>
          <View style={{ width }}>
            <View className="flex-row border-b border-border bg-muted">
              <NameCell scrollX={scrollX} header>
                <Pressable onPress={() => changeSort('name')} hitSlop={8} className="flex-row items-center gap-1">
                  <Text className={`text-[11px] font-semibold uppercase ${arrow('name') ? 'text-primary' : 'text-muted-foreground'}`}>Name</Text>
                  {arrow('name') === 'asc' ? <ArrowUp size={11} color={colors.primary} /> : arrow('name') === 'desc' ? <ArrowDown size={11} color={colors.primary} /> : null}
                </Pressable>
              </NameCell>
              {attributes.map((attribute) => (
                <HeaderCell
                  key={attribute.key}
                  label={`${attribute.label || humanize(attribute.key)}${attribute.unit ? ` (${attribute.unit})` : ''}`}
                  width={COLUMN_WIDTH}
                />
              ))}
              <HeaderCell label="Recorded" width={COLUMN_WIDTH} sort={arrow('createdAt')} onPress={() => changeSort('createdAt')} />
            </View>
            <FlatList
              data={rows}
              keyExtractor={(row) => row.id}
              extraData={inCell}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              onEndReached={loadMore}
              onEndReachedThreshold={0.5}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                setMore(true);
                refetch()
                  // It is said under the rows.
                  .catch(() => undefined)
                  .finally(() => setRefreshing(false));
              }}
              getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
              renderItem={({ item: row, index }) => {
                return (
                  <Pressable
                    onPress={() => showDetail(mikroRoute.entity(row.id))}
                    style={{ height: ROW_HEIGHT }}
                    className={`flex-row items-center border-b border-border/60 active:bg-muted ${index % 2 ? 'bg-muted/20' : ''}`}
                  >
                    <NameCell scrollX={scrollX}>
                      <Text numberOfLines={1} className="text-[13px] font-semibold text-foreground">
                        {row.name}
                      </Text>
                    </NameCell>
                    {attributes.map((attribute) => (
                      <AttributeCell
                        key={attribute.key}
                        row={row}
                        spec={attribute}
                        editing={inCell?.row.id === row.id && inCell.spec.key === attribute.key}
                        onEdit={() => startEdit(row, attribute)}
                        onDone={(value) => finishEdit(row, attribute, value)}
                      />
                    ))}
                    <Text numberOfLines={1} style={{ width: COLUMN_WIDTH }} className="px-3 text-[13px] text-muted-foreground">
                      {dayLabel(row.createdAt)}
                    </Text>
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                loading ? (
                  <ActivityIndicator className="py-8" color={colors.primary} />
                ) : error ? (
                  <Text className="px-4 py-8 text-sm text-destructive">Could not load them: {error.message}</Text>
                ) : (
                  <Text className="px-4 py-8 text-sm text-muted-foreground">{search ? `Nothing matches “${search}”.` : 'None recorded yet.'}</Text>
                )
              }
              ListFooterComponent={
                <>
                  {loadingMore ? <ActivityIndicator className="py-4" color={colors.primary} /> : null}
                  <DockSpacer />
                </>
              }
            />
          </View>
        </Animated.ScrollView>
      </View>
      <ValueSheet
        spec={inSheet?.spec ?? null}
        value={inSheet ? ((inSheet.row.attributes ?? {}) as Record<string, unknown>)[inSheet.spec.key] : null}
        visible={!!inSheet}
        onDone={(value) => inSheet && finishEdit(inSheet.row, inSheet.spec, value)}
        onClose={() => setEditing(null)}
      />
    </View>
  );
}
