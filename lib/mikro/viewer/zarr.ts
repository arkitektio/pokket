// zarrita decodes metadata and string chunks with TextDecoder, which Hermes lacks.
import 'fast-text-encoding';
import type {ApolloClient} from '@apollo/client';
import {decompress} from 'fzstd';
import * as zarr from 'zarrita';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {signedRead, type Range} from './signed';

/**
 * Zarr arrays read on the phone with zarrita, signed per request with the
 * general zarr grant (as orkestrator reads scenes). zarrita's zstd is
 * numcodecs (WASM, which Hermes cannot run): fzstd replaces it; blosc and lz4
 * stay unreadable (metro stubs numcodecs).
 */

class ZstdCodec {
  kind = 'bytes_to_bytes' as const;
  static fromConfig() {
    return new ZstdCodec();
  }
  encode(): Uint8Array {
    throw new Error('The phone does not write zarr.');
  }
  decode(bytes: Uint8Array): Uint8Array {
    return decompress(bytes);
  }
}
zarr.registry.set('zstd', async () => ZstdCodec as never);

type Client = ApolloClient<any>;

/** A zarr store rooted at `storeKey`, every key and range read through a signed url. */
class SignedStore {
  constructor(
    private readonly storeKey: string,
    private readonly client: Client,
    private readonly datalayer: DatalayerEndpoint,
  ) {}

  get(key: zarr.AbsolutePath): Promise<Uint8Array | undefined> {
    return signedRead('zarr', this.client, this.datalayer, `${this.storeKey}${key}`);
  }

  getRange(key: zarr.AbsolutePath, range: Range): Promise<Uint8Array | undefined> {
    return signedRead('zarr', this.client, this.datalayer, `${this.storeKey}${key}`, range);
  }
}

export type ZarrArray = zarr.Array<zarr.DataType, SignedStore>;

type Decoded = Awaited<ReturnType<ZarrArray['getChunk']>>;

/** Decoded chunks kept across tiles and z steps: one 64³ brick serves 64 planes. */
const CHUNK_BUDGET_BYTES = 96 * 1024 * 1024;
const chunks = new Map<string, {chunk: Promise<Decoded>; bytes: number}>();
let chunkBytes = 0;

/** The chunk under `key`, decoded once; least recently read go first past the budget. */
const cachedChunk = (key: string, load: () => Promise<Decoded>): Promise<Decoded> => {
  const hit = chunks.get(key);
  if (hit) {
    chunks.delete(key);
    chunks.set(key, hit);
    return hit.chunk;
  }
  const entry = {chunk: load(), bytes: 0};
  chunks.set(key, entry);
  entry.chunk.then(
    decoded => {
      if (chunks.get(key) !== entry) return;
      entry.bytes = (decoded.data as {byteLength?: number}).byteLength ?? 0;
      chunkBytes += entry.bytes;
      for (const [old, other] of chunks) {
        if (chunkBytes <= CHUNK_BUDGET_BYTES) break;
        // Still loading: counted once it lands.
        if (other.bytes === 0) continue;
        chunks.delete(old);
        chunkBytes -= other.bytes;
      }
    },
    () => {
      if (chunks.get(key) === entry) chunks.delete(key);
    },
  );
  return entry.chunk;
};

let holders = 0;

/** Keeps the decoded chunks while held; the last viewer to let go drops them. */
export const holdChunkCache = (): (() => void) => {
  holders += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holders -= 1;
    if (holders === 0) {
      chunks.clear();
      chunkBytes = 0;
    }
  };
};

const opened = new WeakMap<Client, Map<string, Promise<ZarrArray>>>();

/** The array in the store at `storeKey`, opened once per client, its chunks read through the cache. */
export const openArray = (storeKey: string, client: Client, datalayer: DatalayerEndpoint): Promise<ZarrArray> => {
  const arrays = opened.get(client) ?? new Map<string, Promise<ZarrArray>>();
  opened.set(client, arrays);
  const cacheKey = `${datalayer.own}|${storeKey}`;
  let array = arrays.get(cacheKey);
  if (!array) {
    // v3 pinned: a bare open() probes v2 keys first on a fresh store.
    array = zarr.open.v3(zarr.root(new SignedStore(storeKey, client, datalayer)), {kind: 'array'}).then(arr => {
      const getChunk = arr.getChunk.bind(arr);
      arr.getChunk = (coords, options) => cachedChunk(`${cacheKey}|${coords.join(',')}`, () => getChunk(coords, options));
      return arr;
    });
    array.catch(() => arrays.delete(cacheKey));
    arrays.set(cacheKey, array);
  }
  return array;
};

/** One region of `array`: an index or a [start, stop) range per axis. */
export const readRegion = async (array: ZarrArray, selection: (number | [number, number])[]) => {
  const chunk = await zarr.get(
    array,
    selection.map(s => (typeof s === 'number' ? s : zarr.slice(s[0], s[1]))),
  );
  return chunk as {data: ArrayLike<number> | ArrayLike<bigint>; shape: number[]; stride: number[]};
};
