import { describe, expect, it } from "@jest/globals";
import { hostLabel, knownAddresses } from "../address";

describe("an address as a person reads it", () => {
  it("drops the scheme and a trailing slash", () => {
    expect(hostLabel("https://go.arkitekt.live/")).toBe("go.arkitekt.live");
    expect(hostLabel("http://10.0.2.2:8000")).toBe("10.0.2.2:8000");
  });

  it("keeps a bare lab name, and only the host of a path", () => {
    expect(hostLabel("  jhnnsrs-lab ")).toBe("jhnnsrs-lab");
    expect(hostLabel("https://lab.example/lok/")).toBe("lab.example");
  });

  it("lists each host once, the default last", () => {
    expect(knownAddresses(["https://a.lab/", "http://a.lab", "https://b.lab"], "https://go.arkitekt.live")).toEqual([
      "https://a.lab/",
      "https://b.lab",
      "https://go.arkitekt.live",
    ]);
  });
});
