import * as React from 'react';
import type {TableReader} from './parquet';
import {plainRow, type Row} from './rows';
import {isPlain, viewOf, type SheetQuery} from './sheet';

/** Rows read at once while the table is shown as it is. */
export const BLOCK_ROWS = 200;
/** A phone's list holds at most this many rows; search, filter or sort reach the rest. */
export const MAX_SHEET_ROWS = 200_000;

const asError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

/**
 * The rows of a table's sheet. Shown as it is, a block of `BLOCK_ROWS` at a
 * time, read as it scrolls into view; searched, filtered or sorted, the whole
 * table once (as the table bloks do, `lib/mikro/tables/rows`), then the view
 * is worked out on the phone.
 */
export function useSheet(reader: TableReader | null, query: SheetQuery) {
  const plain = isPlain(query);
  // Each keyed by the reader it was read with: another table starts afresh.
  const [counted, setCounted] = React.useState<{reader: TableReader; total: number} | null>(null);
  const [failed, setFailed] = React.useState<{reader: TableReader; error: Error} | null>(null);
  const [read, setRead] = React.useState<{reader: TableReader; blocks: ReadonlyMap<number, Row[]>} | null>(null);
  const [whole, setWhole] = React.useState<{reader: TableReader; rows: Row[] | null; error: Error | null} | null>(null);
  const asked = React.useRef<{reader: TableReader | null; blocks: Set<number>}>({reader: null, blocks: new Set()});

  React.useEffect(() => {
    if (!reader) return;
    let live = true;
    reader.rowCount().then(
      total => live && setCounted({reader, total}),
      e => live && setFailed({reader, error: asError(e)}),
    );
    return () => {
      live = false;
    };
  }, [reader]);

  /** Read the block that holds row `index`, once. */
  const ensure = React.useCallback(
    (index: number) => {
      if (!reader) return;
      if (asked.current.reader !== reader) asked.current = {reader, blocks: new Set()};
      const block = Math.floor(index / BLOCK_ROWS);
      if (asked.current.blocks.has(block)) return;
      asked.current.blocks.add(block);
      reader.read({rowStart: block * BLOCK_ROWS, rowEnd: (block + 1) * BLOCK_ROWS}).then(
        rows =>
          setRead(was => {
            const blocks = new Map(was?.reader === reader ? was.blocks : []);
            blocks.set(block, rows.map(plainRow));
            return {reader, blocks};
          }),
        e => {
          asked.current.blocks.delete(block);
          setFailed({reader, error: asError(e)});
        },
      );
    },
    [reader],
  );

  // The whole table, the first time the sheet is searched, filtered or sorted.
  const wholeHere = reader && whole?.reader === reader ? whole : null;
  const wantWhole = !plain && !!reader && !wholeHere;
  React.useEffect(() => {
    if (!wantWhole || !reader) return;
    let live = true;
    reader.read().then(
      rows => live && setWhole({reader, rows: rows.map(plainRow), error: null}),
      e => live && setWhole({reader, rows: null, error: asError(e)}),
    );
    return () => {
      live = false;
    };
  }, [wantWhole, reader]);

  const wholeRows = wholeHere?.rows ?? null;
  const view = React.useMemo(() => (!plain && wholeRows ? viewOf(wholeRows, query) : null), [plain, wholeRows, query]);
  const blocks = reader && read?.reader === reader ? read.blocks : null;

  const rowAt = React.useCallback(
    (index: number): Row | undefined => (view ? view[index] : blocks?.get(Math.floor(index / BLOCK_ROWS))?.[index % BLOCK_ROWS]),
    [view, blocks],
  );

  const total = reader && counted?.reader === reader ? counted.total : null;
  const count = view ? view.length : plain ? (total ?? 0) : 0;
  const error = (reader && failed?.reader === reader ? failed.error : null) ?? (!plain ? (wholeHere?.error ?? null) : null);
  return {
    /** Rows in the sheet now. */
    count: Math.min(count, MAX_SHEET_ROWS),
    /** Rows the view has, beyond what the sheet holds. */
    viewCount: count,
    /** Rows the table has. */
    total,
    rowAt,
    ensure: view ? noop : ensure,
    /** Reading the whole table for a search, filter or sort. */
    working: !plain && !wholeHere,
    error,
    /** The first rows, to fit the columns to. */
    firstRows: blocks?.get(0) ?? wholeRows?.slice(0, 100) ?? null,
    /** Changes as rows land. */
    version: blocks,
    /** Rows of the current view, all of them (for a copy as CSV); null while shown as it is. */
    view,
  };
}

const noop = () => undefined;
