import {asDouble, meetsAll, plainCell, sortRows, type Row, type RowCondition} from './rows';

/**
 * The phone's sheet of a table dataset, after orkestrator's
 * `mikro/components/tables` (TableDatasetTable, tableFilters, columnSizing):
 * a search over every column, one filter per column, one sort, and column
 * widths fitted once from what the first rows hold.
 *
 * Pure: the grid (`components/mikro/tables`) holds the state, `useSheet` the reads.
 */

export type SheetSort = {column: string; descending: boolean} | null;

/** One filter per column, keyed by its name, as orkestrator's grid holds them. */
export type SheetFilters = Readonly<Record<string, RowCondition>>;

export type SheetQuery = {search: string; filters: SheetFilters; sort: SheetSort};

export const EMPTY_QUERY: SheetQuery = {search: '', filters: {}, sort: null};

/** Whether the sheet shows the table as it is: then rows are read a block at a time. */
export const isPlain = (query: SheetQuery): boolean =>
  query.search.trim() === '' && Object.keys(query.filters).length === 0 && !query.sort;

/** A cell as the sheet writes it: empty for nothing, numbers as they are, anything else as JSON. */
export const formatCell = (value: unknown): string => {
  const cell = plainCell(value);
  if (cell == null) return '';
  if (typeof cell === 'number') return Number.isInteger(cell) ? String(cell) : String(Number(cell.toPrecision(8)));
  if (typeof cell === 'object') return JSON.stringify(cell);
  return String(cell);
};

/** Whether any cell of the row holds the text, case aside. */
export const rowHolds = (row: Row, needle: string): boolean => {
  const text = needle.trim().toLowerCase();
  if (!text) return true;
  return Object.values(row).some(value => formatCell(value).toLowerCase().includes(text));
};

/** The rows the sheet shows for a query, from the whole table. */
export const viewOf = (rows: readonly Row[], query: SheetQuery): Row[] => {
  const where = Object.values(query.filters);
  const kept = rows.filter(row => meetsAll(row, where) && rowHolds(row, query.search));
  return query.sort ? sortRows(kept, query.sort.column, query.sort.descending) : kept;
};

/** Asc → desc → none, so one control drives all three. */
export const nextSort = (sort: SheetSort, column: string): SheetSort => {
  if (!sort || sort.column !== column) return {column, descending: false};
  return sort.descending ? null : {column, descending: true};
};

/** Set a column's filter, or clear it with null. */
export const withFilter = (filters: SheetFilters, column: string, condition: RowCondition | null): SheetFilters => {
  const next = {...filters};
  if (condition) next[column] = condition;
  else delete next[column];
  return next;
};

const OP_WORDS: Record<string, string> = {eq: '=', ne: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤', contains: '∋'};

/** A filter's words, for its chip: `area ≥ 12`. */
export const describeCondition = (condition: RowCondition): string => {
  const op = condition.op ?? 'eq';
  if (op === 'isNull') return `${condition.column} is empty`;
  if (op === 'notNull') return `${condition.column} is set`;
  return `${condition.column} ${OP_WORDS[op] ?? op} ${formatCell(condition.value) || '(empty)'}`;
};

/** What a long press on a cell offers, as orkestrator's right-click: keep it, drop it, and bounds for a number. */
export const cellFilters = (column: string, value: unknown): {label: string; condition: RowCondition}[] => {
  const cell = plainCell(value);
  if (cell == null) {
    return [
      {label: 'Only empty cells', condition: {column, op: 'isNull'}},
      {label: 'Without empty cells', condition: {column, op: 'notNull'}},
    ];
  }
  const shown = formatCell(cell);
  const options: {label: string; condition: RowCondition}[] = [
    {label: `Only ${shown}`, condition: {column, op: 'eq' as const, value: cell}},
    {label: `Without ${shown}`, condition: {column, op: 'ne' as const, value: cell}},
  ];
  if (asDouble(cell) !== null) {
    options.push(
      {label: `At least ${shown}`, condition: {column, op: 'gte' as const, value: cell}},
      {label: `At most ${shown}`, condition: {column, op: 'lte' as const, value: cell}},
    );
  }
  return options;
};

/** Every row is this tall: the sheet places rows by arithmetic, as orkestrator's does. */
export const ROW_HEIGHT = 34;
/** The row numbers' column. */
export const GUTTER_WIDTH = 52;
export const MIN_COLUMN_WIDTH = 56;
export const MAX_COLUMN_WIDTH = 220;
/** About one character of the sheet's 13px text, and a cell's padding. */
const CHAR_WIDTH = 7.4;
const CELL_PADDING = 24;

/**
 * Column widths, fitted once from the header and the first rows and then
 * kept, so the numbers do not jump sideways on a sort or a search
 * (orkestrator's `columnSizing`).
 */
export const fitWidths = (columns: readonly {name: string; label: string}[], rows: readonly Row[]): Record<string, number> =>
  Object.fromEntries(
    columns.map(column => {
      let longest = column.label.length + 2; // the header's sort arrow
      for (const row of rows.slice(0, 100)) longest = Math.max(longest, formatCell(row[column.name]).length);
      const width = Math.round(longest * CHAR_WIDTH + CELL_PADDING);
      return [column.name, Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width))];
    }),
  );

/** Rows to CSV, quoting what needs it. */
export const rowsToCsv = (columns: readonly string[], rows: readonly Row[]): string => {
  const quote = (text: string) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
  return [columns.map(quote).join(','), ...rows.map(row => columns.map(column => quote(formatCell(row[column]))).join(','))].join('\n');
};
