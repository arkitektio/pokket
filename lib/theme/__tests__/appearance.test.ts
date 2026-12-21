import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));

import { resolveScheme } from "../appearance";
import { buildBrandTokens, buildThemeColors } from "../brandTokens";

const lightness = (triplet: string) => Number(triplet.split(" ")[2].replace("%", ""));

describe("appearance", () => {
  it("follows the phone only when asked to", () => {
    expect(resolveScheme("system", "light")).toBe("light");
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", null)).toBe("dark");
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });

  it("paints light with dark text on a light background, as orkestrator's :root", () => {
    const light = buildBrandTokens(undefined, undefined, "light");
    const dark = buildBrandTokens();
    expect(lightness(light["--background"])).toBeGreaterThan(90);
    expect(lightness(light["--foreground"])).toBeLessThan(15);
    expect(lightness(dark["--background"])).toBeLessThan(10);
    expect(light["--card-foreground"]).toBe(light["--foreground"]);
    expect(buildThemeColors(undefined, undefined, "light").background).not.toBe(buildThemeColors().background);
  });
});
