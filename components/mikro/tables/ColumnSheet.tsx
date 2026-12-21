import { Text } from '@/components/ui/text';
import type { BlokTableColumnFragment } from '@/lib/mikro/api/graphql';
import { humanize } from '@/lib/mikro/format';
import type { TableReader } from '@/lib/mikro/tables/parquet';
import { columnStat, histogram, type ColumnStat, type Histogram, type RowCondition } from '@/lib/mikro/tables/rows';
import { describeCondition, type SheetSort } from '@/lib/mikro/tables/sheet';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import { ArrowDown, ArrowUp, EyeOff, FilterX, X } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const statFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 });
const formatStat = (value: number | null) => (value == null ? '–' : statFormat.format(value));

type Values = { status: 'loading' } | { status: 'ready'; stat: ColumnStat; histogram: Histogram } | { status: 'error'; error: string };

/** A column's values, read whole: its count, fill, spread and distribution. */
function useColumnValues(reader: TableReader | null, column: string | null): Values {
  const [read, setRead] = React.useState<{ reader: TableReader; column: string; values: Values } | null>(null);
  React.useEffect(() => {
    if (!reader || !column) return;
    let live = true;
    reader.read({ columns: [column] }).then(
      (rows) => {
        if (!live) return;
        const cells = rows.map((row) => row[column]);
        setRead({ reader, column, values: { status: 'ready', stat: columnStat(cells, true), histogram: histogram(cells) } });
      },
      (error) =>
        live && setRead({ reader, column, values: { status: 'error', error: error instanceof Error ? error.message : String(error) } }),
    );
    return () => {
      live = false;
    };
  }, [reader, column]);
  return read && read.reader === reader && read.column === column ? read.values : { status: 'loading' };
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-baseline justify-between gap-3 py-1">
      <Text className="text-xs text-muted-foreground">{label}</Text>
      <Text numberOfLines={1} className="shrink text-sm tabular-nums text-foreground">
        {value}
      </Text>
    </View>
  );
}

/** The distribution as bars, the domain under it. */
function Bars({ histogram: hist }: { histogram: NonNullable<Histogram> }) {
  const top = Math.max(...hist.bins, 1);
  return (
    <View className="gap-1">
      <View className="h-16 flex-row items-end gap-px">
        {hist.bins.map((count, index) => (
          <View
            key={index}
            style={{ height: `${Math.max(count ? 4 : 0, (count / top) * 100)}%` }}
            className="flex-1 rounded-t-sm bg-primary/70"
          />
        ))}
      </View>
      <View className="flex-row justify-between">
        <Text className="text-[11px] tabular-nums text-muted-foreground">{formatStat(hist.domain.min)}</Text>
        <Text className="text-[11px] tabular-nums text-muted-foreground">{formatStat(hist.domain.max)}</Text>
      </View>
    </View>
  );
}

function SheetButton({
  icon,
  label,
  onPress,
  active,
}: {
  icon: typeof ArrowUp;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`h-10 flex-row items-center gap-1.5 rounded-full border px-3.5 active:opacity-70 ${
        active ? 'border-primary bg-primary/15' : 'border-border bg-background'
      }`}
    >
      {React.createElement(icon, { size: 14, color: active ? colors.primary : colors.foreground })}
      <Text className="text-[13px] font-medium text-foreground">{label}</Text>
    </Pressable>
  );
}

/**
 * A column's card, opened from its header, as orkestrator's column popover:
 * what it is (role, type, unit, description), its values (count, fill,
 * min, mean, max, distinct, a histogram), and sort, hide and its filter.
 */
export function ColumnSheet({
  column,
  reader,
  sort,
  filter,
  onSort,
  onHide,
  onClearFilter,
  onClose,
}: {
  column: BlokTableColumnFragment | null;
  reader: TableReader | null;
  sort: SheetSort;
  filter: RowCondition | undefined;
  onSort: (sort: SheetSort) => void;
  onHide: () => void;
  onClearFilter: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const values = useColumnValues(reader, column?.name ?? null);
  const sorted = column && sort?.column === column.name ? sort : null;
  return (
    <Modal transparent visible={!!column} animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/40" onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={{ paddingBottom: insets.bottom + 12, maxHeight: '80%' }}
          className="mx-2 mb-2 rounded-[28px] border border-border bg-card"
        >
          {column ? (
            <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }}>
              <View className="flex-row items-start gap-3">
                <View className="min-w-0 flex-1">
                  <Text className="text-lg font-semibold text-foreground">{column.longName || column.name}</Text>
                  {column.longName && column.longName !== column.name ? (
                    <Text className="font-mono text-[11px] text-muted-foreground">{column.name}</Text>
                  ) : null}
                </View>
                <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" className="h-9 w-9 items-center justify-center rounded-full bg-muted">
                  <X size={16} color={colors.foreground} />
                </Pressable>
              </View>
              {column.description ? <Text className="text-sm text-muted-foreground">{column.description}</Text> : null}

              <View className="flex-row flex-wrap gap-2">
                <SheetButton
                  icon={ArrowUp}
                  label="Ascending"
                  active={!!sorted && !sorted.descending}
                  onPress={() => onSort(sorted && !sorted.descending ? null : { column: column.name, descending: false })}
                />
                <SheetButton
                  icon={ArrowDown}
                  label="Descending"
                  active={!!sorted?.descending}
                  onPress={() => onSort(sorted?.descending ? null : { column: column.name, descending: true })}
                />
                <SheetButton icon={EyeOff} label="Hide" onPress={onHide} />
                {filter ? <SheetButton icon={FilterX} label={`Clear ${describeCondition(filter)}`} onPress={onClearFilter} /> : null}
              </View>

              <View className="rounded-2xl border border-border bg-background px-3.5 py-2">
                <Fact label="Role" value={humanize(column.role)} />
                <Fact label="Type" value={column.dtype} />
                {column.unit ? <Fact label="Unit" value={column.unit} /> : null}
                {column.axisType ? <Fact label="Axis" value={humanize(column.axisType)} /> : null}
              </View>

              {values.status === 'loading' ? (
                <View className="flex-row items-center gap-2 py-2">
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text className="text-xs text-muted-foreground">Reading its values…</Text>
                </View>
              ) : values.status === 'error' ? (
                <Text className="text-xs text-destructive">{values.error}</Text>
              ) : (
                <>
                  <View className="rounded-2xl border border-border bg-background px-3.5 py-2">
                    <Fact label="Rows" value={formatStat(values.stat.rows)} />
                    <Fact label="Filled" value={`${formatStat(values.stat.nonNull)} of ${formatStat(values.stat.rows)}`} />
                    {values.stat.distinct != null ? <Fact label="Distinct" value={formatStat(values.stat.distinct)} /> : null}
                    {values.stat.min != null ? <Fact label="Min" value={formatStat(values.stat.min)} /> : null}
                    {values.stat.mean != null ? <Fact label="Mean" value={formatStat(values.stat.mean)} /> : null}
                    {values.stat.max != null ? <Fact label="Max" value={formatStat(values.stat.max)} /> : null}
                  </View>
                  {values.histogram ? <Bars histogram={values.histogram} /> : null}
                </>
              )}
            </ScrollView>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
