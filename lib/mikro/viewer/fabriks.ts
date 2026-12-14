import 'fast-text-encoding';
import type {ApolloClient} from '@apollo/client';
import {decompress} from 'fzstd';
import {parquetMetadataAsync, parquetReadObjects} from 'hyparquet/src/index.js';
import type {AsyncBuffer, FileMetaData} from 'hyparquet/src/index.js';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {COMPRESSORS} from '../tables/parquet';
import {signedRead} from './signed';

/**
 * A fabriks mesh collection read on the phone (orkestrator's
 * `features/meshes/fabriks`, cut to what a 2D section needs): the manifest
 * the server mirrors onto the store, the cell catalog read whole once, and
 * geometry one row group at a time, ranged. Positions are dequantized against
 * the Morton cell's grid box and placed in the world as they decode.
 * MESHOPT blobs need WASM, which Hermes lacks: such collections are refused.
 */

type FileEntry = {path: string; bytes: number | null};

export type Manifest = {
  cellSize: [number, number, number];
  levels: number;
  encoding: {indices: 'UINT32' | 'UINT16'; compression: 'NONE' | 'ZSTD'};
  cells: FileEntry;
  parts: Map<number, FileEntry[]>;
};

const fileEntry = (raw: unknown): FileEntry | null => {
  if (typeof raw === 'string') return {path: raw, bytes: null};
  if (raw && typeof raw === 'object' && typeof (raw as {path?: unknown}).path === 'string') {
    const {path, bytes} = raw as {path: string; bytes?: unknown};
    return {path, bytes: typeof bytes === 'number' ? bytes : null};
  }
  return null;
};

/** The mirrored manifest, or why the phone cannot read the collection. */
export const parseManifest = (store: {grid?: unknown; encoding?: unknown; files?: unknown}): Manifest | string => {
  const grid = store.grid as {cellSize?: unknown; levels?: unknown} | null | undefined;
  const encoding = store.encoding as Record<string, unknown> | null | undefined;
  const files = store.files as {cells?: unknown; levels?: Record<string, unknown[]>} | null | undefined;
  if (!grid || !encoding || !files) return 'its store mirrors no manifest';
  if (encoding.codec !== 'NONE') return `its geometry is ${String(encoding.codec)}-encoded, which needs WebAssembly`;
  if (encoding.positions !== 'UINT16_QUANTIZED_PER_CELL') return `its positions are ${String(encoding.positions)}`;
  const cellSize = grid.cellSize;
  if (!Array.isArray(cellSize) || cellSize.length !== 3 || typeof grid.levels !== 'number') return 'its grid is unreadable';
  const cells = fileEntry(files.cells);
  if (!cells || !files.levels) return 'its manifest names no catalog or parts';
  const parts = new Map<number, FileEntry[]>();
  for (const [level, entries] of Object.entries(files.levels)) {
    const parsed = (entries ?? []).map(fileEntry);
    // A footer sits at a file's end: ranged reads need the length.
    if (parsed.some(entry => !entry || entry.bytes === null)) return 'its manifest records no part lengths';
    parts.set(Number(level), parsed as FileEntry[]);
  }
  return {
    cellSize: cellSize as [number, number, number],
    levels: grid.levels,
    encoding: {indices: encoding.indices === 'UINT16' ? 'UINT16' : 'UINT32', compression: encoding.compression === 'ZSTD' ? 'ZSTD' : 'NONE'},
    cells,
    parts,
  };
};

export type CellRow = {
  level: number;
  cell: number;
  indexCount: number;
  /** Catalog box, in the collection's voxels (slot order). */
  min: [number, number, number];
  max: [number, number, number];
  lodError: number;
  childMask: number;
  part: number;
  rowGroup: number | null;
};

/** Slot values (vertex component order) to world x, y, z: three rows of [s0, s1, s2, 1]. */
export type SlotToWorld = [number[], number[], number[]];

export type DecodedCell = {
  /** World x, y, z per vertex. */
  world: Float32Array;
  indices: Uint32Array | Uint16Array;
  /** Each vertex's object ordinal. */
  ordinals: Float32Array;
  bytes: number;
};

const num = (value: unknown): number => (typeof value === 'bigint' ? Number(value) : Number(value ?? 0));
const nums = (value: unknown): number[] => (Array.isArray(value) ? value.map(num) : []);

const decodeMorton3 = (code: number): [number, number, number] => {
  let [x, y, z] = [0, 0, 0];
  let rest = code;
  for (let shift = 1; rest > 0; shift *= 2) {
    x += (rest % 2) * shift;
    rest = Math.floor(rest / 2);
    y += (rest % 2) * shift;
    rest = Math.floor(rest / 2);
    z += (rest % 2) * shift;
    rest = Math.floor(rest / 2);
  }
  return [x, y, z];
};

/** A cell's grid box (not its catalog box): what positions are quantized against. */
const gridBox = (manifest: Manifest, level: number, cell: number) => {
  const scale = 2 ** level;
  const extent = manifest.cellSize.map(c => c * scale);
  const coords = decodeMorton3(cell);
  return {min: coords.map((c, i) => c * extent[i]), extent};
};

const aligned = (bytes: Uint8Array, length: number): ArrayBuffer => {
  if (bytes.byteLength < length) throw new Error(`A geometry blob holds ${bytes.byteLength} bytes; its row declares ${length}.`);
  const buffer = new ArrayBuffer(length);
  new Uint8Array(buffer).set(bytes.subarray(0, length));
  return buffer;
};

const blob = (value: unknown): Uint8Array => {
  if (value instanceof Uint8Array) return value;
  throw new Error('A geometry blob did not read as bytes.');
};

const GEOMETRY_COLUMNS = ['level', 'cell', 'positions', 'indices', 'vertex_count', 'index_count', 'object_ordinals', 'object_vertex_offsets'];
const CELL_COLUMNS = [
  'level', 'cell', 'index_count',
  'bbox_min_x', 'bbox_min_y', 'bbox_min_z', 'bbox_max_x', 'bbox_max_y', 'bbox_max_z',
  'lod_error', 'child_mask', 'part', 'row_group',
];

type Client = ApolloClient<any>;

export class FabriksReader {
  private catalog: Promise<CellRow[]> | null = null;
  private readonly footers = new Map<string, Promise<FileMetaData>>();

  constructor(
    private readonly storeKey: string,
    readonly manifest: Manifest,
    private readonly client: Client,
    private readonly datalayer: DatalayerEndpoint,
  ) {}

  private read(path: string, range?: {offset: number; length: number}) {
    return signedRead('fabriks', this.client, this.datalayer, `${this.storeKey}/${path}`, range);
  }

  /** Every cell of every level: one whole-file read, kept. */
  cells(): Promise<CellRow[]> {
    this.catalog ??= this.read(this.manifest.cells.path).then(async bytes => {
      if (!bytes) throw new Error('The collection has no cell catalog.');
      const file: AsyncBuffer = {
        byteLength: bytes.byteLength,
        slice: (start, end) => bytes.slice(start, end ?? bytes.byteLength).buffer,
      };
      const rows = await parquetReadObjects({file, columns: CELL_COLUMNS, compressors: COMPRESSORS});
      return rows.map(row => ({
        level: num(row.level),
        cell: num(row.cell),
        indexCount: num(row.index_count),
        min: [num(row.bbox_min_x), num(row.bbox_min_y), num(row.bbox_min_z)],
        max: [num(row.bbox_max_x), num(row.bbox_max_y), num(row.bbox_max_z)],
        lodError: num(row.lod_error),
        childMask: num(row.child_mask),
        part: num(row.part),
        rowGroup: row.row_group == null ? null : num(row.row_group),
      }));
    });
    return this.catalog;
  }

  /** The cells `wanted` of one row group (or a whole part), decoded and placed by `toWorld`. */
  async readGroup(level: number, part: number, rowGroup: number | null, wanted: Set<number>, toWorld: SlotToWorld) {
    const entry = this.manifest.parts.get(level)?.[part];
    if (!entry || entry.bytes === null) throw new Error(`The manifest names no part ${part} of level ${level}.`);
    const byteLength = entry.bytes;
    const file: AsyncBuffer = {
      byteLength,
      slice: async (start, end) => {
        const bytes = await this.read(entry.path, {offset: start, length: (end ?? byteLength) - start});
        if (!bytes) throw new Error(`${entry.path} is missing.`);
        return bytes.slice().buffer;
      },
    };
    let metadata = this.footers.get(entry.path);
    if (!metadata) {
      metadata = parquetMetadataAsync(file);
      this.footers.set(entry.path, metadata);
    }
    const meta = await metadata;
    let rowStart = 0;
    let rowEnd = Number(meta.num_rows);
    if (rowGroup !== null) {
      for (let g = 0; g < rowGroup; g++) rowStart += Number(meta.row_groups[g].num_rows);
      rowEnd = rowStart + Number(meta.row_groups[rowGroup].num_rows);
    }
    // Blobs are BYTE_ARRAY: hyparquet would read them as text by default.
    const rows = await parquetReadObjects({file, metadata: meta, rowStart, rowEnd, columns: GEOMETRY_COLUMNS, compressors: COMPRESSORS, utf8: false});
    const out = new Map<number, DecodedCell>();
    for (const row of rows) {
      const cell = num(row.cell);
      if (num(row.level) !== level || !wanted.has(cell)) continue;
      out.set(cell, this.decode(row, level, cell, toWorld));
    }
    return out;
  }

  private decode(row: Record<string, unknown>, level: number, cell: number, toWorld: SlotToWorld): DecodedCell {
    const {compression, indices: indexType} = this.manifest.encoding;
    const unpack = (value: unknown) => (compression === 'ZSTD' ? decompress(blob(value)) : blob(value));
    const vertexCount = num(row.vertex_count);
    const indexCount = num(row.index_count);
    const quantized = new Uint16Array(aligned(unpack(row.positions), vertexCount * 6));
    const box = gridBox(this.manifest, level, cell);
    const world = new Float32Array(vertexCount * 3);
    const [rx, ry, rz] = toWorld;
    for (let v = 0; v < vertexCount; v++) {
      const s0 = box.min[0] + (quantized[v * 3] / 65535) * box.extent[0];
      const s1 = box.min[1] + (quantized[v * 3 + 1] / 65535) * box.extent[1];
      const s2 = box.min[2] + (quantized[v * 3 + 2] / 65535) * box.extent[2];
      world[v * 3] = rx[0] * s0 + rx[1] * s1 + rx[2] * s2 + rx[3];
      world[v * 3 + 1] = ry[0] * s0 + ry[1] * s1 + ry[2] * s2 + ry[3];
      world[v * 3 + 2] = rz[0] * s0 + rz[1] * s1 + rz[2] * s2 + rz[3];
    }
    const stride = indexType === 'UINT16' ? 2 : 4;
    const raw = aligned(unpack(row.indices), indexCount * stride);
    const indices = stride === 2 ? new Uint16Array(raw) : new Uint32Array(raw);
    // Offsets are START offsets, one per object: object k ends where k+1 starts.
    const ordinals = new Float32Array(vertexCount);
    const objectOrdinals = nums(row.object_ordinals);
    const offsets = nums(row.object_vertex_offsets);
    objectOrdinals.forEach((ordinal, k) => ordinals.fill(ordinal, offsets[k] ?? 0, Math.min(offsets[k + 1] ?? vertexCount, vertexCount)));
    return {world, indices, ordinals, bytes: world.byteLength + indices.byteLength + ordinals.byteLength};
  }
}
