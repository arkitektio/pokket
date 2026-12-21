import { DockSpacer } from '@/components/navigation/DockSpacer';
import { ActionSheet, type ActionSheetOption } from '@/components/navigation/ActionSheet';
import { Text } from '@/components/ui/text';
import { ColumnRole, type BlokTableColumnFragment, type BlokTableFragment } from '@/lib/mikro/api/graphql';
import type { TableReader } from '@/lib/mikro/tables/parquet';
import type { Row } from '@/lib/mikro/tables/rows';
import {
  cellFilters,
  describeCondition,
  EMPTY_QUERY,
  fitWidths,
  formatCell,
  GUTTER_WIDTH,
  nextSort,
  ROW_HEIGHT,
  rowsToCsv,
  withFilter,
  type SheetQuery,
} from '@/lib/mikro/tables/sheet';
import { MAX_SHEET_ROWS, useSheet } from '@/lib/mikro/tables/useSheet';
import { useDockInset } from '@/lib/dock';
import { useThemeColors } from '@/lib/theme/BrandProvider';
import * as Clipboard from 'expo-clipboard';
import { ArrowDown, ArrowUp, Axis3d, Columns3, Copy, ListFilter, Search, X } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, VirtualizedList } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { toast } from 'sonner-native';
import { ColumnSheet } from './ColumnSheet';

type Column = BlokTableColumnFragment;
type Cell = { index: number; column: string };

const countFormat = new Intl.NumberFormat();
const formatCount = (count: number) => countFormat.format(count);

/** The row numbers, held at the left edge while the sheet scrolls sideways. */
function Gutter({ scrollX, children, header }: { scrollX: SharedValue<number>; children?: React.ReactNode; header?: boolean }) {
  const held = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, scrollX.get()) }] }));
  return (
    <Animated.View
      style={[{ width: GUTTER_WIDTH, height: ROW_HEIGHT }, held]}
      className={`absolute left-0 top-0 items-end justify-center border-r border-border pr-2.5 ${header ? 'bg-muted' : 'bg-card'}`}
    >
      {children}
    </Animated.View>
  );
}

const SheetRow = React.memo(function SheetRow({
  index,
  row,
  columns,
  widths,
  scrollX,
  selected,
  onCell,
  onCellMenu,
  ensure,
}: {
  index: number;
  row: Row | undefined;
  columns: Column[];
  widths: Record<string, number>;
  scrollX: SharedValue<number>;
  selected: string | null;
  onCell: (cell: Cell) => void;
  onCellMenu: (cell: Cell, value: unknown) => void;
  ensure: (index: number) => void;
}) {
  React.useEffect(() => {
    if (!row) ensure(index);
  }, [row, index, ensure]);
  return (
    <View style={{ height: ROW_HEIGHT, paddingLeft: GUTTER_WIDTH }} className={`flex-row border-b border-border/60 ${index % 2 ? 'bg-muted/20' : ''}`}>
      {columns.map((column) => (
        <Pressable
          key={column.name}
          disabled={!row}
          onPress={() => onCell({ index, column: column.name })}
          onLongPress={() => onCellMenu({ index, column: column.name }, row?.[column.name])}
          style={{ width: widths[column.name] }}
          className={`justify-center border-r border-border/40 px-2 ${selected === column.name ? 'border border-primary bg-primary/10' : ''}`}
        >
          {row ? (
            <Text numberOfLines={1} className="text-center text-[13px] tabular-nums text-foreground">
              {formatCell(row[column.name])}
            </Text>
          ) : (
            <View className="mx-auto h-2.5 w-2/3 rounded-full bg-muted" />
          )}
        </Pressable>
      ))}
      <Gutter scrollX={scrollX}>
        <Text className="text-[11px] tabular-nums text-muted-foreground">{index + 1}</Text>
      </Gutter>
    </View>
  );
});

/** A round chip in the bar over the sheet. */
function Chip({ label, icon, onPress, onClear, active }: { label: string; icon?: typeof X; onPress?: () => void; onClear?: () => void; active?: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress ?? onClear}
      accessibilityRole="button"
      accessibilityLabel={onClear ? `Remove ${label}` : label}
      className={`h-8 flex-row items-center gap-1.5 rounded-full border px-3 active:opacity-70 ${
        active ? 'border-primary/50 bg-primary/10' : 'border-border bg-background'
      }`}
    >
      {icon ? React.createElement(icon, { size: 13, color: active ? colors.primary : colors.foreground }) : null}
      <Text numberOfLines={1} className="max-w-[180px] text-[12px] text-foreground">
        {label}
      </Text>
      {onClear ? <X size={12} color={colors.mutedForeground} /> : null}
    </Pressable>
  );
}

/**
 * A table dataset's rows as a sheet, after orkestrator's TableDatasetTable:
 * search over every column, filter chips, a sticky header whose names open
 * the column's card (sort, hide, its values), row numbers held at the left,
 * column widths fitted once. Tap a cell to read it whole in the bar under
 * the sheet; hold it to filter by it or copy it.
 */
export function TableSheet({ table, reader }: { table: BlokTableFragment; reader: TableReader | null }) {
  const colors = useThemeColors();
  const dockInset = useDockInset();
  const [typed, setTyped] = React.useState('');
  const [query, setQuery] = React.useState<SheetQuery>(EMPTY_QUERY);
  const [hidden, setHidden] = React.useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = React.useState<Column | null>(null);
  const [selected, setSelected] = React.useState<Cell | null>(null);
  const [menu, setMenu] = React.useState<{ cell: Cell; value: unknown } | null>(null);
  const [columnsOpen, setColumnsOpen] = React.useState(false);
  const [sheetHeight, setSheetHeight] = React.useState(0);


  const all = React.useMemo(() => [...table.columns].sort((a, b) => a.order - b.order), [table.columns]);
  const columns = React.useMemo(() => all.filter((column) => !hidden.has(column.name)), [all, hidden]);
  const sheet = useSheet(reader, query);

  // Fitted once, from the first rows, then kept (orkestrator's columnSizing).
  const [widths, setWidths] = React.useState<Record<string, number> | null>(null);
  const firstRows = sheet.firstRows;
  if (!widths && firstRows) {
    setWidths(fitWidths(all.map((column) => ({ name: column.name, label: column.longName || column.name })), firstRows));
  }
  const sized = widths ?? fitWidths(all.map((column) => ({ name: column.name, label: column.longName || column.name })), []);
  const sheetWidth = GUTTER_WIDTH + columns.reduce((sum, column) => sum + sized[column.name], 0);

  const scrollX = useSharedValue(0);
  const onScrollX = useAnimatedScrollHandler((event) => {
    scrollX.set(event.contentOffset.x);
  });

  const list = React.useRef<InstanceType<typeof VirtualizedList>>(null);
  // A new view starts at the top, with nothing picked.
  const changeQuery = React.useCallback((change: (was: SheetQuery) => SheetQuery) => {
    setQuery(change);
    setSelected(null);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  // The search runs once typing rests: it reads every cell.
  React.useEffect(() => {
    const timer = setTimeout(() => changeQuery((was) => (was.search === typed ? was : { ...was, search: typed })), 300);
    return () => clearTimeout(timer);
  }, [typed, changeQuery]);

  const filters = Object.values(query.filters);
  const selectedValue = selected ? sheet.rowAt(selected.index)?.[selected.column] : undefined;
  const selectedColumn = selected ? all.find((column) => column.name === selected.column) : undefined;

  const copy = (text: string, what: string) => {
    void Clipboard.setStringAsync(text).then(() => toast.success(`Copied ${what}`));
  };

  const menuOptions: ActionSheetOption[] = menu
    ? [
        { label: 'Copy value', onPress: () => copy(formatCell(menu.value), 'the value') },
        ...cellFilters(menu.cell.column, menu.value).map((option) => ({
          label: option.label,
          onPress: () => changeQuery((was) => ({ ...was, filters: withFilter(was.filters, option.condition.column, option.condition) })),
        })),
      ]
    : [];

  const status = sheet.error
    ? sheet.error.message
    : sheet.working
      ? 'Reading the whole table…'
      : sheet.total == null
        ? 'Reading the table…'
        : sheet.viewCount === sheet.total
          ? `${formatCount(sheet.total)} rows · ${formatCount(columns.length)} of ${formatCount(all.length)} columns`
          : `${formatCount(sheet.viewCount)} of ${formatCount(sheet.total)} rows`;

  return (
    <View className="flex-1">
      {/* Search and what narrows the sheet. */}
      <View className="gap-2 px-3 pb-2">
        <View className="flex-row items-center gap-2">
          <View className="h-10 flex-1 flex-row items-center gap-2 rounded-full border border-border bg-card px-3.5">
            <Search size={15} color={colors.mutedForeground} />
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder="Search all columns…"
              placeholderTextColor={colors.mutedForeground}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              className="flex-1 text-[14px] text-foreground"
            />
            {typed ? (
              <Pressable onPress={() => setTyped('')} hitSlop={8} accessibilityLabel="Clear search">
                <X size={14} color={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => setColumnsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Columns"
            className={`h-10 flex-row items-center gap-1.5 rounded-full border px-3 active:opacity-70 ${hidden.size ? 'border-primary/50 bg-primary/10' : 'border-border bg-card'}`}
          >
            <Columns3 size={15} color={hidden.size ? colors.primary : colors.foreground} />
            {hidden.size ? <Text className="text-[12px] text-foreground">{hidden.size} hidden</Text> : null}
          </Pressable>
        </View>
        {filters.length || query.sort ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {query.sort ? (
              <Chip
                active
                icon={query.sort.descending ? ArrowDown : ArrowUp}
                label={query.sort.column}
                onClear={() => changeQuery((was) => ({ ...was, sort: null }))}
              />
            ) : null}
            {filters.map((condition) => (
              <Chip
                key={condition.column}
                active
                icon={ListFilter}
                label={describeCondition(condition)}
                onClear={() => changeQuery((was) => ({ ...was, filters: withFilter(was.filters, condition.column, null) }))}
              />
            ))}
            <Chip label="Clear all" onPress={() => changeQuery((was) => ({ ...EMPTY_QUERY, search: was.search }))} />
          </ScrollView>
        ) : null}
        <View className="flex-row items-center gap-2">
          {sheet.working || sheet.total == null ? <ActivityIndicator size="small" color={colors.primary} /> : null}
          <Text numberOfLines={1} className={`flex-1 text-xs ${sheet.error ? 'text-destructive' : 'text-muted-foreground'}`}>
            {status}
          </Text>
          {sheet.view?.length ? (
            <Pressable onPress={() => copy(rowsToCsv(columns.map((column) => column.name), sheet.view ?? []), `${formatCount(sheet.view?.length ?? 0)} rows as CSV`)} hitSlop={8}>
              <Text className="text-xs font-semibold text-primary">Copy CSV</Text>
            </Pressable>
          ) : null}
        </View>
        {sheet.viewCount > MAX_SHEET_ROWS ? (
          <Text className="text-xs text-muted-foreground">
            The first {formatCount(MAX_SHEET_ROWS)} rows can be scrolled to; search, filter or sort to reach the rest.
          </Text>
        ) : null}
      </View>

      {/* The sheet: sideways it scrolls as one, down only its rows, under the header. */}
      <View
        onLayout={(event) => setSheetHeight(Math.floor(event.nativeEvent.layout.height) - 2)}
        className="mx-3 flex-1 overflow-hidden rounded-2xl border border-border bg-card"
      >
        <Animated.ScrollView horizontal bounces={false} onScroll={onScrollX} scrollEventThrottle={16} showsHorizontalScrollIndicator={false}>
          <View style={{ width: Math.max(sheetWidth, 1), height: Math.max(sheetHeight, ROW_HEIGHT) }}>
            <View style={{ height: ROW_HEIGHT, paddingLeft: GUTTER_WIDTH }} className="flex-row border-b border-border bg-muted">
              {columns.map((column) => {
                const sorted = query.sort?.column === column.name ? query.sort : null;
                const filtered = !!query.filters[column.name];
                return (
                  <Pressable
                    key={column.name}
                    onPress={() => setOpened(column)}
                    onLongPress={() => changeQuery((was) => ({ ...was, sort: nextSort(was.sort, column.name) }))}
                    accessibilityRole="button"
                    accessibilityLabel={`${column.longName || column.name}: its values, sort and hide`}
                    style={{ width: sized[column.name] }}
                    className={`flex-row items-center justify-center gap-1 border-r border-border/60 px-2 active:bg-accent ${filtered ? 'bg-primary/10' : ''}`}
                  >
                    {column.role === ColumnRole.Coordinate ? <Axis3d size={11} color={colors.mutedForeground} /> : null}
                    {filtered ? <ListFilter size={11} color={colors.primary} /> : null}
                    <Text numberOfLines={1} className="shrink text-[12px] font-semibold text-foreground">
                      {column.longName || column.name}
                    </Text>
                    {sorted ? React.createElement(sorted.descending ? ArrowDown : ArrowUp, { size: 11, color: colors.primary }) : null}
                  </Pressable>
                );
              })}
              <Gutter scrollX={scrollX} header>
                <Text className="text-[11px] text-muted-foreground">#</Text>
              </Gutter>
            </View>
            <VirtualizedList
              ref={list}
              getItemCount={() => sheet.count}
              getItem={(_, index) => index}
              keyExtractor={(index) => String(index)}
              getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
              extraData={[sheet.version, sheet.view, columns, sized, selected]}
              initialNumToRender={24}
              maxToRenderPerBatch={30}
              windowSize={7}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: index }: { item: number }) => (
                <SheetRow
                  index={index}
                  row={sheet.rowAt(index)}
                  columns={columns}
                  widths={sized}
                  scrollX={scrollX}
                  selected={selected?.index === index ? selected.column : null}
                  onCell={setSelected}
                  onCellMenu={(cell, value) => setMenu({ cell, value })}
                  ensure={sheet.ensure}
                />
              )}
              ListEmptyComponent={
                !sheet.working && sheet.total != null ? (
                  <View style={{ width: 260 }} className="p-4">
                    <Text className="text-sm text-muted-foreground">No rows match.</Text>
                  </View>
                ) : undefined
              }
              ListFooterComponent={<DockSpacer />}
            />
          </View>
        </Animated.ScrollView>
      </View>

      {/* The cell tapped, whole: a spreadsheet's formula bar. */}
      {selected && selectedColumn ? (
        <View style={{ marginBottom: dockInset }} className="mx-3 mt-2 flex-row items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-4 pr-1.5">
          <Text numberOfLines={1} className="max-w-[40%] text-xs font-semibold text-primary">
            {selectedColumn.longName || selectedColumn.name} · {selected.index + 1}
          </Text>
          <Text numberOfLines={2} selectable className="flex-1 text-[13px] tabular-nums text-foreground">
            {formatCell(selectedValue) || '(empty)'}
            {selectedColumn.unit ? <Text className="text-xs text-muted-foreground"> {selectedColumn.unit}</Text> : null}
          </Text>
          <Pressable
            onPress={() => copy(formatCell(selectedValue), 'the value')}
            accessibilityLabel="Copy value"
            className="h-8 w-8 items-center justify-center rounded-full bg-muted active:opacity-70"
          >
            <Copy size={14} color={colors.foreground} />
          </Pressable>
          <Pressable onPress={() => setSelected(null)} accessibilityLabel="Close" className="h-8 w-8 items-center justify-center rounded-full bg-muted active:opacity-70">
            <X size={14} color={colors.foreground} />
          </Pressable>
        </View>
      ) : null}

      <ActionSheet
        visible={!!menu}
        title={menu ? all.find((column) => column.name === menu.cell.column)?.longName || menu.cell.column : undefined}
        message={menu ? `Row ${menu.cell.index + 1}: ${formatCell(menu.value) || '(empty)'}` : undefined}
        options={menuOptions}
        onClose={() => setMenu(null)}
      />
      <ActionSheet
        visible={columnsOpen}
        title="Columns"
        message="Tap to show or hide"
        options={[
          ...all.map((column) => ({
            label: `${hidden.has(column.name) ? '○' : '●'}  ${column.longName || column.name}`,
            onPress: () =>
              setHidden((was) => {
                const next = new Set(was);
                if (next.has(column.name)) next.delete(column.name);
                else next.add(column.name);
                return next;
              }),
          })),
          ...(hidden.size ? [{ label: 'Show all', onPress: () => setHidden(new Set()) }] : []),
        ]}
        onClose={() => setColumnsOpen(false)}
      />
      <ColumnSheetHost
        opened={opened}
        reader={reader}
        query={query}
        onQuery={changeQuery}
        onHide={(name) => setHidden((was) => new Set(was).add(name))}
        onClose={() => setOpened(null)}
      />
    </View>
  );
}

function ColumnSheetHost({
  opened,
  reader,
  query,
  onQuery,
  onHide,
  onClose,
}: {
  opened: Column | null;
  reader: TableReader | null;
  query: SheetQuery;
  onQuery: (change: (was: SheetQuery) => SheetQuery) => void;
  onHide: (name: string) => void;
  onClose: () => void;
}) {
  return (
    <ColumnSheet
      column={opened}
      reader={reader}
      sort={query.sort}
      filter={opened ? query.filters[opened.name] : undefined}
      onSort={(sort) => {
        onQuery((was) => ({ ...was, sort }));
        onClose();
      }}
      onHide={() => {
        if (opened) onHide(opened.name);
        onClose();
      }}
      onClearFilter={() => {
        if (opened) onQuery((was) => ({ ...was, filters: withFilter(was.filters, opened.name, null) }));
        onClose();
      }}
      onClose={onClose}
    />
  );
}

