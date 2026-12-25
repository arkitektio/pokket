import type { ApolloClient } from "@apollo/client";
import { presignUrl } from "@/lib/datalayer/presign";
import type { DatalayerEndpoint } from "@/lib/datalayer/useDatalayer";
import {
  GeneralMediaAccessGrantFragment,
  RequestGeneralMediaAccessDocument,
  RequestGeneralMediaAccessMutation,
  RequestGeneralMediaAccessMutationVariables,
} from "../api/graphql";
import { grantExpiresAt, signingWindow } from "./window";

type Client = ApolloClient<any>;
type Credentials = GeneralMediaAccessGrantFragment & { expiresAt: number };

/** Ask again this long before a grant runs out, so a url signed at the end still loads. */
const REFRESH_SKEW_MS = 60_000;

type Entry = { credentials?: Credentials; pending?: Promise<Credentials> };
/** One grant per client: a profile switch builds a new client, and its grant is another organization's. */
const grants = new WeakMap<Client, Entry>();

const mediaCredentials = (client: Client): Promise<Credentials> => {
  const entry = grants.get(client) ?? {};
  grants.set(client, entry);
  if (entry.credentials && Date.now() < entry.credentials.expiresAt - REFRESH_SKEW_MS) {
    return Promise.resolve(entry.credentials);
  }
  if (entry.pending) return entry.pending;

  entry.pending = client
    .mutate<RequestGeneralMediaAccessMutation, RequestGeneralMediaAccessMutationVariables>({
      mutation: RequestGeneralMediaAccessDocument,
      variables: { input: {} },
    })
    .then(({ data }) => {
      const grant = data?.requestGeneralMediaAccess;
      if (!grant) throw new Error("No media access was granted");
      entry.credentials = { ...grant, expiresAt: grantExpiresAt(grant.expiresIn, Date.now()) };
      return entry.credentials;
    })
    .finally(() => {
      entry.pending = undefined;
    });
  return entry.pending;
};

/** Urls signed so far, by client: signing is a dozen hashes in JavaScript, and a page of tiles asks for many at once. */
const signed = new WeakMap<Client, Map<string, { url: string; until: number }>>();

const signedKey = (media: { key: string }, datalayer: DatalayerEndpoint) => `${datalayer.reached ?? ""} ${datalayer.own}/${media.key}`;

/** A media object's url if it was signed before and still holds, without waiting for anything. */
export const signedMediaUrl = (media: { key: string }, client: Client, datalayer: DatalayerEndpoint): string | null => {
  const known = signed.get(client)?.get(signedKey(media, datalayer));
  return known && Date.now() < known.until ? known.url : null;
};

/**
 * A url an `<Image>` can load for a media object (a snapshot). Signed from the
 * start of the hour, so the same picture has the same url all hour; the image
 * cache goes by the object's key (`SnapshotImage`), so it outlives the hour.
 */
export const mediaUrl = async (
  media: { key: string },
  client: Client,
  datalayer: DatalayerEndpoint,
): Promise<string> => {
  const known = signedMediaUrl(media, client, datalayer);
  if (known) return known;
  const credentials = await mediaCredentials(client);
  const { at, expiresSeconds } = signingWindow(Date.now(), credentials.expiresAt);
  const url = presignUrl(
    { url: `${datalayer.own}/${credentials.bucket}/${media.key}`, credentials, at, expiresSeconds },
    datalayer.reached,
  );
  const urls = signed.get(client) ?? new Map<string, { url: string; until: number }>();
  signed.set(client, urls);
  urls.set(signedKey(media, datalayer), { url, until: at.getTime() + expiresSeconds * 1000 - REFRESH_SKEW_MS });
  return url;
};
