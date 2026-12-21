import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/rekuest/funcs", () => ({}));
jest.mock("@/lib/mikro/funcs", () => ({}));
jest.mock("@/lib/alpaka/funcs", () => ({}));
jest.mock("@/lib/lok/funcs", () => ({}));
import { constraintInput } from "../options";

describe("constraintInput", () => {
  it("sends only what the server takes", () => {
    const fromPort = { __typename: "Requires", key: "@mikro/n_channels", operator: "LTE", value: 1 };
    expect(constraintInput(fromPort)).toEqual({ key: "@mikro/n_channels", operator: "LTE", value: 1 });
    expect(constraintInput({ key: "@mikro/x", operator: "EXISTS" })).toEqual({ key: "@mikro/x", operator: "EXISTS" });
  });
});
