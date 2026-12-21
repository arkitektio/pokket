import { aliasToHttpPath } from "../arkitekt/alias/helpers";
import type { Alias } from "../arkitekt/fakts/faktsSchema";

/**
 * Where lok's own media (avatars, logos) is served: the coordination server's
 * base path, as orkestrator's `useLokResolve`. lok signs a link and takes the
 * store's address off it (`/bucket/key?X-Amz-…`), so it needs this base in front.
 */

/** The server, from lok's fakts route (`https://host[/prefix]/lok/f/`); no trailing slash. */
export const coordinationBase = (endpointBaseUrl: string): string => {
  const url = new URL(endpointBaseUrl);
  const path = url.pathname.replace(/\/lok\/f\/?$/, "").replace(/\/+$/, "");
  return `${url.origin}${path}`;
};

/** The server, from the address lok itself is reached at (`https://host[/prefix]/lok`). */
export const baseFromLokAlias = (alias: Alias): string =>
  aliasToHttpPath(alias, "").replace(/\/+$/, "").replace(/\/lok$/, "");

/** A media path as a url: an absolute url (or a data url) as it is, a path under `base`. */
export const resolveLokMedia = (base: string | null, key: string | null | undefined): string | null => {
  if (!key) return null;
  if (/^(https?:|data:)/.test(key)) return key;
  if (!base) return null;
  return key.startsWith("/") ? `${base}${key}` : `${base}/${key}`;
};
