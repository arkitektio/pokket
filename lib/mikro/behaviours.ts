import {
  CalendarClock,
  Dna,
  Droplet,
  Fingerprint,
  Link2,
  type LucideIcon,
  Magnet,
  Package,
  QrCode,
  Refrigerator,
  ShoppingCart,
  Sun,
  Waypoints,
} from "lucide-react-native";
import { BehaviourType } from "./api/graphql";

/* What a kind does (its behaviours), in words: orkestrator's `behaviours.ts`, read only. */

/** A behaviour's name as a row's label: "Fluoresces", "Stored". */
export const BEHAVIOUR_LABEL: Record<BehaviourType, string> = {
  [BehaviourType.Fluoresces]: "Fluoresces",
  [BehaviourType.Stains]: "Stains",
  [BehaviourType.Binds]: "Binds",
  [BehaviourType.Bears]: "Carries",
  [BehaviourType.Encodes]: "Codes for",
  [BehaviourType.Expires]: "Expires",
  [BehaviourType.Relates]: "Relates",
  [BehaviourType.Storable]: "Stored",
  [BehaviourType.Orderable]: "Ordered",
  [BehaviourType.Quantified]: "Counted",
  [BehaviourType.Identifiable]: "Identifiable",
  [BehaviourType.Barcoded]: "Barcoded",
};

export const BEHAVIOUR_ICON: Record<BehaviourType, LucideIcon> = {
  [BehaviourType.Fluoresces]: Sun,
  [BehaviourType.Stains]: Droplet,
  [BehaviourType.Binds]: Magnet,
  [BehaviourType.Bears]: Link2,
  [BehaviourType.Encodes]: Dna,
  [BehaviourType.Expires]: CalendarClock,
  [BehaviourType.Relates]: Waypoints,
  [BehaviourType.Storable]: Refrigerator,
  [BehaviourType.Orderable]: ShoppingCart,
  [BehaviourType.Quantified]: Package,
  [BehaviourType.Identifiable]: Fingerprint,
  [BehaviourType.Barcoded]: QrCode,
};

/** The order a kind's behaviours are told in: what it is, then how it is handled. */
const ORDER: BehaviourType[] = [
  BehaviourType.Fluoresces,
  BehaviourType.Stains,
  BehaviourType.Binds,
  BehaviourType.Bears,
  BehaviourType.Encodes,
  BehaviourType.Relates,
  BehaviourType.Storable,
  BehaviourType.Expires,
  BehaviourType.Quantified,
  BehaviourType.Orderable,
  BehaviourType.Identifiable,
  BehaviourType.Barcoded,
];

/** A kind's behaviours, grouped by type in `ORDER`, the groups it has none of left out. */
export const groupBehaviours = <B extends { type: BehaviourType }>(behaviours: readonly B[]): { type: BehaviourType; items: B[] }[] =>
  ORDER.map((type) => ({ type, items: behaviours.filter((b) => b.type === type) })).filter((group) => group.items.length > 0);

/** Whether a kind has a behaviour of this type, the same for every one or each its own. */
export const hasBehaviour = (kind: { behaviours: readonly { type: BehaviourType }[] }, type: BehaviourType) =>
  kind.behaviours.some((b) => b.type === type);

type Offer = { vendor: string; catalogNumber?: string | null; packSize?: string | null };

/** "Abcam ab150169 · 500 µg". */
export const offerText = (offer: Offer) =>
  [[offer.vendor, offer.catalogNumber].filter(Boolean).join(" "), offer.packSize].filter(Boolean).join(" · ");

const LENGTH_IN_NM: Record<string, number> = { nm: 1, "µm": 1000, "μm": 1000, um: 1000, mm: 1e6, m: 1e9, pm: 1e-3, "å": 0.1 };

/** A length (`"488 nm"`, `"0.488 µm"`) in nanometres; a bare number is nanometres; null when unreadable. */
export const toNanometers = (value: string | number | null | undefined): number | null => {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const match = /^\s*(-?\d+(?:\.\d+)?(?:e-?\d+)?)\s*([a-zA-Zµμå]*)\s*$/.exec(value);
  if (!match) return null;
  const unit = match[2]!.toLowerCase();
  const factor = unit ? LENGTH_IN_NM[unit] : 1;
  return factor == null ? null : Number(match[1]) * factor;
};

/**
 * The colour a wavelength is seen as, as an `rgb()` string (orkestrator's
 * `wavelengthToColor`): ultraviolet drawn violet, infrared deep red.
 */
export const wavelengthToColor = (nm: number): string => {
  const w = Math.min(Math.max(nm, 380), 750);
  let r = 0;
  let g = 0;
  let b = 0;
  if (w < 440) [r, g, b] = [(440 - w) / 60, 0, 1];
  else if (w < 490) [r, g, b] = [0, (w - 440) / 50, 1];
  else if (w < 510) [r, g, b] = [0, 1, (510 - w) / 20];
  else if (w < 580) [r, g, b] = [(w - 510) / 70, 1, 0];
  else if (w < 645) [r, g, b] = [1, (645 - w) / 65, 0];
  else [r, g, b] = [1, 0, 0];
  const floor = 0.25;
  const channel = (value: number) => Math.round(255 * (floor + (1 - floor) * value));
  return `rgb(${channel(r)}, ${channel(g)}, ${channel(b)})`;
};

/** The band a peak bar spans: the visible, with a little ultraviolet and infrared. */
export const BAND = { from: 340, to: 780 };

/** Where a wavelength sits along the band, 0 to 1. */
export const bandPosition = (nm: number) => Math.min(1, Math.max(0, (nm - BAND.from) / (BAND.to - BAND.from)));

export type ExpiryTone = "expired" | "soon" | "later";

/** Within this many days, an expiry needs someone. */
export const SOON_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

/** Whole days from `today` to an ISO date, both read as calendar days. */
export const daysUntil = (iso: string, today: Date = new Date()): number => {
  const [year, month, day] = iso.split("-").map(Number);
  const then = Date.UTC(year!, month! - 1, day!);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((then - now) / DAY);
};

/** How an expiry date reads next to today: "expired 3 days ago", "expires today", "expires in 12 days". */
export const expiryOf = (iso: string, today: Date = new Date()): { text: string; tone: ExpiryTone } => {
  const days = daysUntil(iso, today);
  const tone: ExpiryTone = days < 0 ? "expired" : days <= SOON_DAYS ? "soon" : "later";
  if (days < -1) return { text: `expired ${-days} days ago`, tone };
  if (days === -1) return { text: "expired yesterday", tone };
  if (days === 0) return { text: "expires today", tone };
  if (days === 1) return { text: "expires tomorrow", tone };
  return { text: `expires in ${days} days`, tone };
};

/** An amount with its unit, without trailing zeros: "12.5 ml", "3 vials". */
export const amountText = (amount: number, unit: string) => `${Number(amount.toFixed(3))} ${unit}`.trim();

