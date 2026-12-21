import { describe, expect, it } from "@jest/globals";
import { codeText, linkIn, referenceOf, referencesOf, scanRoute } from "../codes";

/** mikro's rules for a reference (`resolve_reference`): one token; with a scheme it is the whole organization's. */
const shared = (reference: string) => /^[a-z][a-z0-9+.-]*:/.test(reference) && !/\s/.test(reference);

describe("a code as a reference", () => {
  it("is always the whole organization's, whatever the label says", () => {
    for (const code of ["0123456789", "FD00123456", "Box 3 / A1", "ABC:12", "(01)04012345\u001d(10)X 7", "50%", "epigliom:EPI-017"]) {
      expect(shared(referenceOf(code))).toBe(true);
    }
  });

  it("reads back as the label says it", () => {
    for (const code of ["0123456789", "Box 3 / A1", "50% EtOH", "ABC:12", "epigliom:EPI-017"]) expect(codeText(referenceOf(code))).toBe(code);
    expect(codeText(referenceOf("01\u001d10"))).toBe("01 10");
    expect(codeText("typed-in-by-hand")).toBe("typed-in-by-hand");
  });

  it("keeps one that has a scheme already, and never tells two labels as one", () => {
    expect(referenceOf("epigliom:EPI-017")).toBe("epigliom:EPI-017");
    expect(referenceOf("a b")).not.toBe(referenceOf("a%20b"));
  });

  it("is also looked for as it was typed in elsewhere", () => {
    expect(referencesOf(" 0123 ")).toEqual(["barcode:0123", "0123"]);
    expect(referencesOf("epigliom:1")).toEqual(["epigliom:1"]);
  });
});

describe("a code that is a link", () => {
  it("is a page of pokket, and nothing else is", () => {
    expect(linkIn("pokket://mikro/entities/5")?.path).toBe("/mikro/entities/5");
    expect(linkIn("https://vendor.example/lot/7")).toBeNull();
    expect(linkIn("0123456789")).toBeNull();
  });

  it("names the entity it labels in its address", () => {
    expect(scanRoute()).toBe("/mikro/scan");
    expect(scanRoute("7")).toBe("/mikro/scan?entity=7");
  });
});
