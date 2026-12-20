import * as Crypto from "expo-crypto";
import * as ExpoLinking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { z } from "zod";
import { EnhancedManifest } from "../types";
import { FaktsEndpoint } from "./endpointSchema";
import { GrantResult, splitGrantResponse } from "./pollToken";
import { SIGNED_IN_PATH, type SignedIn, awaitSignedIn, base64url, signedInOf } from "./redirectCallback";

/** lok's answer to starting a sign-in by redirect (`/o/app-redirect/`). */
export const RedirectStartSchema = z.object({
  status: z.string(),
  client_id: z.string(),
  authorization_url: z.string().url(),
  token_endpoint: z.string().url(),
  issuer: z.string().nullish(),
  expires_in: z.number(),
});

/**
 * lok would not start a sign-in by redirect (or could not be asked). Nothing
 * was opened yet, so the device code can still be used instead.
 */
export class RedirectUnavailable extends Error {}

/** How long a link may trail the browser closing, on Android, before it counts as cancelled. */
const LINK_GRACE_MS = 2000;

const pkce = async () => {
  const verifier = base64url(Crypto.getRandomBytes(32));
  const digest = await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    new TextEncoder().encode(verifier) as BufferSource,
  );
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
};

/**
 * Sign in by redirect: authorization code with PKCE, approved on the same
 * page as a device code. The browser comes back to the app (`pokket://fakts/signed-in`)
 * with a code, and the app trades it at the token endpoint for tokens and its
 * services, as the device code's poll does. Nothing is polled, and the app is
 * back in front the moment the approver decides.
 *
 * The link comes back by two paths: the auth session answers it (iOS, and
 * Android while the app lives), and `+native-intent` hands it over
 * (`claimSignedIn`). Whichever is first counts.
 */
export const redirectFlow = async ({
  endpoint,
  controller,
  manifest,
  expirationTime,
  requestMeshKey = false,
}: {
  endpoint: FaktsEndpoint & { app_redirect_endpoint: string };
  controller: AbortController;
  manifest: EnhancedManifest;
  expirationTime?: number;
  requestMeshKey?: boolean;
}): Promise<GrantResult> => {
  const { verifier, challenge } = await pkce();
  const state = base64url(Crypto.getRandomBytes(16));
  const redirectUri = ExpoLinking.createURL(SIGNED_IN_PATH);

  let response: Response;
  try {
    response = await fetch(endpoint.app_redirect_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        manifest,
        redirect_uri: redirectUri,
        code_challenge: challenge,
        code_challenge_method: "S256",
        state,
        expiration_time_seconds: expirationTime,
        requested_client_kind: "mobile",
        request_auth_key: !!endpoint.mesh_coord_url && requestMeshKey,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) throw error;
    throw new RedirectUnavailable(error instanceof Error ? error.message : String(error));
  }
  const json = await response.json().catch(() => ({}));
  const parsed = RedirectStartSchema.safeParse(json);
  if (!response.ok || json.status !== "granted" || !parsed.success) {
    const detail = json.details?.[0]?.msg;
    throw new RedirectUnavailable(
      detail || json.error_description || json.error || "The sign-in by redirect was refused",
    );
  }
  const started = parsed.data;

  const signedIn = await new Promise<SignedIn | null>((resolve, reject) => {
    let settled = false;
    const finish = (value: SignedIn | null, error?: Error) => {
      if (settled) return;
      settled = true;
      release();
      controller.signal.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve(value);
    };
    const release = awaitSignedIn(state, (value) => finish(value));
    const onAbort = () => {
      try {
        WebBrowser.dismissAuthSession();
      } catch {
        // Nothing open to dismiss (Android has no session to close).
      }
      finish(null, new Error("User Cancelled"));
    };
    controller.signal.addEventListener("abort", onAbort);

    WebBrowser.openAuthSessionAsync(started.authorization_url, redirectUri).then(
      (result) => {
        const value = result.type === "success" ? signedInOf(result.url) : null;
        if (value?.state === state) finish(value);
        // Closed without a link: on Android the link may still be on its way.
        else setTimeout(() => finish(null), LINK_GRACE_MS);
      },
      (error) => finish(null, error instanceof Error ? error : new Error(String(error))),
    );
  });

  if (!signedIn) throw new Error("User Cancelled");
  if (signedIn.issuer && started.issuer && signedIn.issuer !== started.issuer) {
    // RFC 9207: a code from another server than the one asked is never traded.
    throw new Error("The sign-in came back from another server");
  }
  if ("error" in signedIn) {
    throw new Error(
      signedIn.error === "access_denied"
        ? "The authorization request was declined"
        : signedIn.errorDescription || signedIn.error,
    );
  }

  const token = await fetch(started.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: signedIn.code,
      // Approving the app again may keep its earlier client: the code says which.
      client_id: signedIn.clientId ?? started.client_id,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }).toString(),
    signal: controller.signal,
  });
  const tokenJson = await token.json().catch(() => ({}));
  if (!token.ok || tokenJson.error) {
    throw new Error(
      tokenJson.error_description || tokenJson.error || `Token request failed: ${token.status}`,
    );
  }
  return splitGrantResponse(tokenJson);
};
