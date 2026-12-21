import { describe, expect, it, jest } from "@jest/globals";
import { BarcodeSymbology } from "../api/graphql";
import { labelOf, referenceOf } from "../codes";
import { codeSvg, LABEL_SIZES, labelsHtml } from "../labels";

jest.mock("@/lib/mikro/funcs", () => ({}));

const label = (n: number) => ({ name: `Tube ${n}`, kind: "Tube", reference: `barcode:7K3M9QX${n % 10}` });
const size = (key: string) => LABEL_SIZES.find((one) => one.key === key)!;

describe("a label", () => {
  it("draws its code, as a Data Matrix or a QR code", () => {
    const matrix = codeSvg("7K3M9QXA", BarcodeSymbology.DataMatrix);
    const qr = codeSvg("7K3M9QXA", BarcodeSymbology.Qr);
    for (const svg of [matrix, qr]) expect(svg).toMatch(/^<svg[\s\S]*<path[\s\S]*<\/svg>\s*$/);
    expect(matrix).not.toBe(qr);
  });

  it("says what is read back as the same reference", () => {
    for (const reference of ["barcode:7K3M9QXA", "epigliom:EPI-017", referenceOf("01\u001d10 X%")]) {
      expect(referenceOf(labelOf(reference))).toBe(reference);
    }
  });

  it("is a page each on a roll, and 24 to a sheet of A4", () => {
    const labels = Array.from({ length: 25 }, (_, n) => label(n));
    const pages = (key: string) => labelsHtml(labels, size(key), BarcodeSymbology.DataMatrix).split('class="page"').length - 1;
    expect(pages("small")).toBe(25);
    expect(pages("a4")).toBe(2);
  });

  it("prints a name as it is written, not as markup", () => {
    const html = labelsHtml([{ ...label(1), name: '<img src=x onerror="1">' }], size("small"), BarcodeSymbology.Qr);
    expect(html).not.toContain("<img");
    expect(html).toContain("&#60;img");
  });
});
