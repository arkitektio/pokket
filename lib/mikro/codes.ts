import { parseIncomingLink } from "../deeplink/incoming";
import type { ShareRequest } from "../deeplink/shareScope";

/**
 * Codes on things: a QR code, a Data Matrix (ECC 200) on a tube, a barcode on
 * a label, kept as the entity's `reference`.
 *
 * mikro reads a reference's reach off its spelling: one with a scheme
 * (`epigliom:EPI-017`) names one thing in the whole organization, a plain one
 * only one of the app that wrote it, so the same tube could be made again from
 * another app. A label means the same to everyone: what it says is kept as
 * `barcode:<what it says>`, unless it is a reference with a scheme already.
 * A reference has no whitespace, which a label may.
 */
const SCHEME = "barcode:";

/** mikro's own rule (`resolve_reference`): lower case, then a colon. */
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/;

/** What a reference may not hold: whitespace and control characters (GS1 separates its parts by one); `%`, since it escapes them. */
const UNSAFE = /[\s\u0000-\u001f\u007f%]/g;

/** What a code says, as the reference it is kept under. */
export const referenceOf = (code: string): string => {
  const text = code.trim();
  if (HAS_SCHEME.test(text) && !/\s/.test(text)) return text;
  return SCHEME + text.replace(UNSAFE, (character) => encodeURIComponent(character));
};

/** The references a scanned code may be kept under: ours first, then as it is (typed in by hand, or by another app). */
export const referencesOf = (code: string): string[] => [...new Set([referenceOf(code), code.trim()])];

/** What a label must say to be read back as `reference`, to the character. */
export const labelOf = (reference: string): string => {
  if (!reference.startsWith(SCHEME)) return reference;
  const text = reference.slice(SCHEME.length);
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** The same for a person to read: a separator nobody can see is a space. */
export const codeText = (reference: string): string => labelOf(reference).replace(/[\u0000-\u001f\u007f]/g, " ");

/** The page of pokket a code is a link to (a shared link, a desktop's), or null for any other code. */
export const linkIn = (code: string): ShareRequest | null => {
  try {
    return parseIncomingLink(code.trim());
  } catch {
    return null;
  }
};

/** Labelling one entity (`entity`), or finding what a code is on. */
export const scanRoute = (entity?: string) => (entity ? `/mikro/scan?entity=${encodeURIComponent(entity)}` : "/mikro/scan");
