import { describe, expect, it } from "@jest/globals";
import { parseIncomingLink } from "@/lib/deeplink/incoming";
import type { StoredProfile } from "@/lib/arkitekt/fakts/profileStorageSchema";
import { homeLinkFor, homeLinkUrl } from "../homeLink";

const profile = {
  identity: { baseUrl: "https://lab.example", organizationId: "org1", hubId: "hub1" },
  label: { organizationName: "Lab" },
} as unknown as StoredProfile;

describe("homeLink", () => {
  it("opens the page in the login it was made in", () => {
    const request = parseIncomingLink(homeLinkUrl("/mikro/protocols/7", profile));
    expect(request?.path).toBe("/mikro/protocols/7");
    expect(request?.scope).toMatchObject({ org: "org1", hub: "hub1" });
  });

  it("opens the page as it is without a login", () => {
    expect(parseIncomingLink(homeLinkUrl("/tasks/3", null))?.path).toBe("/tasks/3");
  });

  it("says what the page is, its name and where", () => {
    expect(homeLinkFor({ route: "/mikro/protocols/7", kind: "Protocol", title: "Fix and stain", module: "Mikro", profile })).toMatchObject({
      kind: "Protocol · Mikro",
      title: "Fix and stain",
      detail: "Lab",
    });
    expect(homeLinkFor({ route: "/mail", kind: "Mail", module: "Mail", profile: null })).toMatchObject({
      kind: "Mail",
      title: "Mail",
      detail: "Opens in pokket",
    });
  });
});
