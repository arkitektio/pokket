// zarrita decodes metadata and string chunks with TextDecoder, which Hermes lacks.
import 'fast-text-encoding';
import type {ApolloClient} from '@apollo/client';
import {decompress} from 'fzstd';
import * as zarr from 'zarrita';
import {presignUrl} from '@/lib/datalayer/presign';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {
  type GeneralZarrAccessGrantFragment,
  RequestGeneralZarrAccessDocument,
  type RequestGeneralZarrAccessMutation,
  type RequestGeneralZarrAccessMutationVariables,
} from '../api/graphql';
import {grantExpiresAt, signingWindow} from '../media/window';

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
type Credentials = GeneralZarrAccessGrantFragment & {expiresAt: number};

const REFRESH_SKEW_MS = 60_000;

type Entry = {credentials?: Credentials; pending?: Promise<Credentials>};
const grants = new WeakMap<Client, Entry>();

const zarrCredentials = (client: Client): Promise<Credentials> => {
  const entry = grants.get(client) ?? {};
  grants.set(client, entry);
  const current = entry.credentials;
  if (current && Date.now() < current.expiresAt - REFRESH_SKEW_MS) return Promise.resolve(current);
  if (entry.pending) return entry.pending;
  entry.pending = client
    .mutate<RequestGeneralZarrAccessMutation, RequestGeneralZarrAccessMutationVariables>({
      mutation: RequestGeneralZarrAccessDocument,
      variables: {input: {}},
    })
    .then(({data}) => {
      const grant = data?.requestGeneralZarrAccess;
      if (!grant) throw new Error('No zarr access was granted.');
      entry.credentials = {...grant, expiresAt: grantExpiresAt(grant.expiresIn, Date.now())};
      return entry.credentials;
    })
    .finally(() => {
      entry.pending = undefined;
    });
  return entry.pending;
};

type Range = {offset: number; length: number} | {suffixLength: number};

/** A zarr store rooted at `storeKey`, every key and range read through a signed url. */
class SignedStore {
  constructor(
    private readonly storeKey: string,
    private readonly client: Client,
    private readonly datalayer: DatalayerEndpoint,
  ) {}

  get(key: zarr.AbsolutePath): Promise<Uint8Array | undefined> {
    return this.read(key);
  }

  getRange(key: zarr.AbsolutePath, range: Range): Promise<Uint8Array | undefined> {
    return this.read(key, range);
  }

  private async read(key: string, range?: Range): Promise<Uint8Array | undefined> {
    const credentials = await zarrCredentials(this.client);
    const {at, expiresSeconds} = signingWindow(Date.now(), credentials.expiresAt);
    const url = presignUrl(
      {url: `${this.datalayer.own}/${credentials.bucket}/${this.storeKey}${key}`, credentials, at, expiresSeconds},
      this.datalayer.reached,
    );
    const headers: Record<string, string> = {};
    if (range) {
      headers.Range =
        'suffixLength' in range ? `bytes=-${range.suffixLength}` : `bytes=${range.offset}-${range.offset + range.length - 1}`;
    }
    const response = await fetch(url, {headers});
    if (response.status === 404) return undefined;
    if (response.status !== 200 && response.status !== 206) {
      throw new Error(`The datalayer answered ${response.status} for ${key}.`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!range || response.status === 206) return bytes;
    // The range was ignored and the whole object sent.
    return 'suffixLength' in range
      ? bytes.subarray(Math.max(0, bytes.byteLength - range.suffixLength))
      : bytes.subarray(range.offset, range.offset + range.length);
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
