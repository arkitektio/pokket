import { redirectParams } from "@/lib/authflow/redirect";

/**
 * Where a sign-in by redirect (`redirect.ts`) comes back to: the app's own
 * link, which lok sends the browser to with the code once someone approves.
 */
export const SIGNED_IN_PATH = "fakts/signed-in";

/** Whether a link is a sign-in by redirect coming back. */
export const isSignedInLink = (path: string) =>
  path.replace(/^[a-z][a-z0-9+.-]*:\/\/\/?/i, "").replace(/^\//, "").startsWith(SIGNED_IN_PATH);

/** What lok sends back: a code for the client, or the approver's refusal. */
export type SignedIn =
  | { state: string; code: string; clientId: string | null; issuer: string | null }
  | { state: string; error: string; errorDescription: string | null; issuer: string | null };

export const signedInOf = (url: string): SignedIn | null => {
  const params = redirectParams(url);
  const { state, code } = params;
  if (!state) return null;
  const issuer = params.iss || null;
  if (params.error) {
    return { state, error: params.error, errorDescription: params.error_description || null, issuer };
  }
  return code ? { state, code, clientId: params.client_id || null, issuer } : null;
};

const waiting = new Map<string, (signedIn: SignedIn) => void>();

/** The sign-in that started `state` takes its link while it waits. */
export const awaitSignedIn = (state: string, take: (signedIn: SignedIn) => void) => {
  waiting.set(state, take);
  return () => {
    if (waiting.get(state) === take) waiting.delete(state);
  };
};

/**
 * Hand a link that came back to the sign-in waiting on it (`+native-intent`).
 * Returns whether one took it. One no sign-in waits for (the app was killed
 * meanwhile) goes nowhere: its code is useless without the verifier, which
 * only the sign-in that started it had.
 */
export const claimSignedIn = (url: string): boolean => {
  const signedIn = signedInOf(url);
  const take = signedIn && waiting.get(signedIn.state);
  if (!take || !signedIn) return false;
  waiting.delete(signedIn.state);
  take(signedIn);
  return true;
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Unpadded base64url (RFC 4648 §5), as PKCE writes verifiers and challenges. */
export const base64url = (bytes: Uint8Array): string => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += ALPHABET[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += ALPHABET[n & 63];
  }
  return out;
};

/** For tests: forget every waiting sign-in. */
export const resetSignedIn = () => waiting.clear();
