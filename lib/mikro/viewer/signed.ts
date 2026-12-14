import type {ApolloClient} from '@apollo/client';
import {presignUrl} from '@/lib/datalayer/presign';
import type {DatalayerEndpoint} from '@/lib/datalayer/useDatalayer';
import {
  RequestGeneralFabriksAccessDocument,
  type RequestGeneralFabriksAccessMutation,
  RequestGeneralZarrAccessDocument,
  type RequestGeneralZarrAccessMutation,
} from '../api/graphql';
import {grantExpiresAt, signingWindow} from '../media/window';

/**
 * Objects the viewer reads, signed per request with a general grant: zarr
 * stores and fabriks mesh prefixes each have their own (separate credentials),
 * one per client and kind, refreshed shortly before they run out.
 */

export type GrantKind = 'zarr' | 'fabriks';
type Client = ApolloClient<any>;
type Credentials = {
  accessKey: string;
  secretKey: string;
  sessionToken: string;
  region: string;
  bucket: string;
  expiresAt: number;
};

const REFRESH_SKEW_MS = 60_000;

type Entry = {credentials?: Credentials; pending?: Promise<Credentials>};
const grants = new WeakMap<Client, Map<GrantKind, Entry>>();

const request = async (client: Client, kind: GrantKind) => {
  if (kind === 'fabriks') {
    const {data} = await client.mutate<RequestGeneralFabriksAccessMutation>({mutation: RequestGeneralFabriksAccessDocument, variables: {input: {}}});
    return data?.requestGeneralFabriksAccess;
  }
  const {data} = await client.mutate<RequestGeneralZarrAccessMutation>({mutation: RequestGeneralZarrAccessDocument, variables: {input: {}}});
  return data?.requestGeneralZarrAccess;
};

const credentialsFor = (client: Client, kind: GrantKind): Promise<Credentials> => {
  const kinds = grants.get(client) ?? new Map<GrantKind, Entry>();
  grants.set(client, kinds);
  const entry = kinds.get(kind) ?? {};
  kinds.set(kind, entry);
  const current = entry.credentials;
  if (current && Date.now() < current.expiresAt - REFRESH_SKEW_MS) return Promise.resolve(current);
  if (entry.pending) return entry.pending;
  entry.pending = request(client, kind)
    .then(grant => {
      if (!grant) throw new Error(`No ${kind} access was granted.`);
      entry.credentials = {...grant, expiresAt: grantExpiresAt(grant.expiresIn, Date.now())};
      return entry.credentials;
    })
    .finally(() => {
      entry.pending = undefined;
    });
  return entry.pending;
};

export type Range = {offset: number; length: number} | {suffixLength: number};

/** `path` (under the grant's bucket) read through a signed url; undefined when it is not there. */
export const signedRead = async (
  kind: GrantKind,
  client: Client,
  datalayer: DatalayerEndpoint,
  path: string,
  range?: Range,
): Promise<Uint8Array | undefined> => {
  const credentials = await credentialsFor(client, kind);
  const {at, expiresSeconds} = signingWindow(Date.now(), credentials.expiresAt);
  const url = presignUrl({url: `${datalayer.own}/${credentials.bucket}/${path}`, credentials, at, expiresSeconds}, datalayer.reached);
  const headers: Record<string, string> = {};
  if (range) {
    headers.Range = 'suffixLength' in range ? `bytes=-${range.suffixLength}` : `bytes=${range.offset}-${range.offset + range.length - 1}`;
  }
  const response = await fetch(url, {headers});
  if (response.status === 404) return undefined;
  if (response.status !== 200 && response.status !== 206) {
    throw new Error(`The datalayer answered ${response.status} for ${path}.`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!range || response.status === 206) return bytes;
  // The range was ignored and the whole object sent.
  return 'suffixLength' in range
    ? bytes.subarray(Math.max(0, bytes.byteLength - range.suffixLength))
    : bytes.subarray(range.offset, range.offset + range.length);
};
