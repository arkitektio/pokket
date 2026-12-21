import { encodeShareScope, profileScope } from "@/lib/deeplink/shareScope";
import type { StoredProfile } from "@/lib/arkitekt/fakts/profileStorageSchema";

/** What a home-screen widget shows and opens: one page of pokket. */
export type HomeLink = { kind: string; title: string; detail: string; url: string };

/**
 * The link a widget opens. Scoped to the login it was made in, so it opens
 * the page in that organization even after you have switched to another
 * (the gate, `/open`, switches back or says why it cannot).
 */
export const homeLinkUrl = (route: string, profile: StoredProfile | null): string =>
  `pokket://${profile ? encodeShareScope(profileScope(profile), route) : route}`;

/**
 * The widget for a page: what it is and which module ("Protocol · Mikro"),
 * its name, and the organization it is in.
 */
export const homeLinkFor = ({
  route,
  kind,
  title,
  module,
  profile,
}: {
  route: string;
  kind?: string | null;
  title?: string | null;
  module?: string | null;
  profile: StoredProfile | null;
}): HomeLink => {
  const label = profile?.label;
  return {
    kind: [kind, module].filter((part, at, all) => part && all.indexOf(part) === at).join(" · ") || "pokket",
    title: title || module || "pokket",
    detail: label?.organizationName || label?.deploymentName || "Opens in pokket",
    url: homeLinkUrl(route, profile),
  };
};
