import { describe, expect, it } from "@jest/globals";

import { isApprovedLink } from "../approval";

describe("the approval link", () => {
  it("is known in every shape the router hands it over", () => {
    expect(isApprovedLink("pokket://fakts/approved")).toBe(true);
    expect(isApprovedLink("orkestrator:///fakts/approved")).toBe(true);
    expect(isApprovedLink("/fakts/approved")).toBe(true);
  });

  it("leaves other links alone", () => {
    expect(isApprovedLink("pokket://mikro/entities/3")).toBe(false);
    expect(isApprovedLink("/share")).toBe(false);
  });
});
