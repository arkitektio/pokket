/**
 * An address as a person reads it: the host (with its port), without the
 * scheme or a trailing slash. `https://go.arkitekt.live/` → `go.arkitekt.live`;
 * a bare lab name stays as it is (discovery tries https, then http).
 */
export const hostLabel = (address: string): string => {
  const trimmed = address.trim().replace(/\/+$/, "");
  const bare = trimmed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  return bare.split("/")[0] ?? bare;
};

/** The addresses kept logins came from, newest first, each once, by host. */
export const knownAddresses = (bases: readonly string[], fallback: string): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const base of [...bases, fallback]) {
    const host = hostLabel(base);
    if (!host || seen.has(host)) continue;
    seen.add(host);
    out.push(base);
  }
  return out;
};
