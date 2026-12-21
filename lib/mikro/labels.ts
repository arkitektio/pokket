import { toSVG } from "@bwip-js/generic";
import { BarcodeSymbology } from "./api/graphql";
import { codeText, labelOf } from "./codes";

/** Labels for things: their code as a scanner reads it, their name and the code as a person does. */

export type Label = { name: string; kind: string; reference: string };

export type LabelSize = {
  key: string;
  label: string;
  detail: string;
  /** One label, in millimetres. */
  width: number;
  height: number;
  /** Many to a page of A4, instead of one label a page (a label printer's roll). */
  sheet?: { columns: number; rows: number };
};

export const LABEL_SIZES: readonly LabelSize[] = [
  { key: "tube", label: "Tube", detail: "25 × 10 mm", width: 25, height: 10 },
  { key: "small", label: "Small", detail: "38 × 19 mm", width: 38, height: 19 },
  { key: "medium", label: "Medium", detail: "50 × 25 mm", width: 50, height: 25 },
  { key: "large", label: "Large", detail: "62 × 29 mm", width: 62, height: 29 },
  { key: "a4", label: "A4 sheet", detail: "24 a page, 70 × 37 mm", width: 70, height: 37, sheet: { columns: 3, rows: 8 } },
];

/** A code as an SVG picture: black on white, whatever the app looks like, with the quiet edge a scanner needs. */
export const codeSvg = (code: string, symbology: BarcodeSymbology): string =>
  toSVG({
    bcid: symbology === BarcodeSymbology.Qr ? "qrcode" : "datamatrix",
    text: code,
    scale: 4,
    padding: symbology === BarcodeSymbology.Qr ? 4 : 2,
    backgroundcolor: "FFFFFF",
    barcolor: "000000",
  });

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const labelHtml = (label: Label, size: LabelSize, symbology: BarcodeSymbology) => {
  const says = codeText(label.reference);
  // The square as high as the label; on a tube there is no room for the kind.
  const lines = [`<b>${escapeHtml(label.name)}</b>`, size.height >= 19 ? `<span>${escapeHtml(label.kind)}</span>` : "", `<code>${escapeHtml(says)}</code>`];
  return `<div class="label"><div class="code">${codeSvg(labelOf(label.reference), symbology)}</div><div class="text">${lines.join("")}</div></div>`;
};

/** The page to print: a label each, or sheets of them. */
export const labelsHtml = (labels: readonly Label[], size: LabelSize, symbology: BarcodeSymbology): string => {
  const { width, height, sheet } = size;
  const page = sheet ? { width: 210, height: 297 } : { width, height };
  const margin = Math.max(0.8, Math.min(3, height * 0.08));
  const code = height - 2 * margin;
  const type = Math.max(1.7, Math.min(3.6, height * 0.13));
  const perPage = sheet ? sheet.columns * sheet.rows : 1;
  const pages: string[] = [];
  for (let at = 0; at < labels.length; at += perPage) {
    pages.push(`<div class="page">${labels.slice(at, at + perPage).map((label) => labelHtml(label, size, symbology)).join("")}</div>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
@page { size: ${page.width}mm ${page.height}mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #fff; color: #000; font-family: Helvetica, Arial, sans-serif; }
.page { width: ${page.width}mm; height: ${sheet ? sheet.rows * height : height}mm; overflow: hidden; display: flex; flex-wrap: wrap; align-content: flex-start; page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
.label { width: ${width}mm; height: ${height}mm; padding: ${margin}mm; display: flex; align-items: center; overflow: hidden; }
.code { flex: none; width: ${code}mm; height: ${code}mm; }
.code svg { display: block; width: 100%; height: 100%; }
.text { flex: 1; min-width: 0; padding-left: ${margin}mm; font-size: ${type}mm; line-height: 1.25; }
.text > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.text b { white-space: normal; max-height: 2.5em; overflow-wrap: anywhere; }
.text code { font-family: Menlo, Consolas, monospace; font-size: 0.85em; }
</style></head><body>${pages.join("")}</body></html>`;
};
