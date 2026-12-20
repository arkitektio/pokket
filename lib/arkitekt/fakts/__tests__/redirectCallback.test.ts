import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  awaitSignedIn,
  base64url,
  claimSignedIn,
  isSignedInLink,
  resetSignedIn,
  signedInOf,
} from "../redirectCallback";

afterEach(resetSignedIn);

describe("base64url", () => {
  it("writes RFC 4648 §5 without padding", () => {
    expect(base64url(new Uint8Array([]))).toBe("");
    expect(base64url(new Uint8Array([0xfb]))).toBe("-w");
    expect(base64url(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
    expect(base64url(new TextEncoder().encode("foobar"))).toBe("Zm9vYmFy");
  });
});

describe("isSignedInLink", () => {
  it("knows the link a sign-in comes back by", () => {
    expect(isSignedInLink("pokket://fakts/signed-in?code=a&state=b")).toBe(true);
    expect(isSignedInLink("/fakts/signed-in?code=a")).toBe(true);
    expect(isSignedInLink("pokket://fakts/approved")).toBe(false);
  });
});

describe("signedInOf", () => {
  it("reads the code, the client and the issuer", () => {
    expect(signedInOf("pokket://fakts/signed-in?code=c1&client_id=k&state=s1&iss=https%3A%2F%2Flok")).toEqual({
      state: "s1",
      code: "c1",
      clientId: "k",
      issuer: "https://lok",
    });
  });

  it("reads a refusal", () => {
    expect(signedInOf("pokket://fakts/signed-in?error=access_denied&state=s1")).toEqual({
      state: "s1",
      error: "access_denied",
      errorDescription: null,
      issuer: null,
    });
  });

  it("ignores a link without a state", () => {
    expect(signedInOf("pokket://fakts/signed-in?code=c1")).toBeNull();
  });
});

describe("claimSignedIn", () => {
  it("hands the link to the sign-in waiting on its state, once", () => {
    const take = jest.fn();
    awaitSignedIn("s1", take);
    expect(claimSignedIn("pokket://fakts/signed-in?code=c&state=other")).toBe(false);
    expect(claimSignedIn("pokket://fakts/signed-in?code=c&state=s1")).toBe(true);
    expect(take).toHaveBeenCalledTimes(1);
    expect(claimSignedIn("pokket://fakts/signed-in?code=c&state=s1")).toBe(false);
  });

  it("stops waiting once released", () => {
    const take = jest.fn();
    const release = awaitSignedIn("s1", take);
    release();
    expect(claimSignedIn("pokket://fakts/signed-in?code=c&state=s1")).toBe(false);
  });
});
