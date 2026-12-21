import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const KEY = "pokket.dockArrangement";

/** In an arrangement, the line between the dock's row (before it) and its tray (after). */
export const BAR_END = "|";
/** The most entries the row has room for beside Back. */
export const BAR_MAX = 3;

/**
 * The kind of page a path is, whatever object it shows: `/mail/thread/42` and
 * `/mail/thread/7` are both `/mail/thread/:id`. A part with a digit names an
 * object (as `isDetailPath` reads it).
 */
export const pageKindOf = (pathname: string) =>
  "/" +
  pathname
    .split("?")[0]
    .split("/")
    .filter(Boolean)
    .map((part) => (/\d/.test(part) ? ":id" : part))
    .join("/");

type ArrangementState = {
  /** By page kind: entry keys in your order, with `BAR_END` where the row ends. */
  byKind: Record<string, string[]>;
  setArrangement: (kind: string, keys: string[] | null) => void;
};

/**
 * How you arranged the dock for each kind of page (not for each object):
 * which actions stand in its row and in what order, the rest in the tray.
 * Kept on the phone.
 */
export const useDockArrangement = create<ArrangementState>((set, get) => ({
  byKind: {},
  setArrangement: (kind, keys) => {
    const byKind = { ...get().byKind };
    if (keys) byKind[kind] = keys;
    else delete byKind[kind];
    set({ byKind });
    AsyncStorage.setItem(KEY, JSON.stringify(byKind)).catch(() => undefined);
  },
}));

AsyncStorage.getItem(KEY)
  .then((stored) => {
    if (!stored) return;
    const byKind: unknown = JSON.parse(stored);
    if (byKind && typeof byKind === "object" && !Array.isArray(byKind))
      useDockArrangement.setState((state) => ({ byKind: { ...(byKind as Record<string, string[]>), ...state.byKind } }));
  })
  .catch(() => undefined);

/**
 * Entries split into the row and the tray by an arrangement: the ones it
 * names first, in its order, then new ones in their own order (in the tray
 * once something was arranged). Unarranged, the first `defaultRow` stand in
 * the row.
 */
export const arrange = <T extends { key: string }>(entries: T[], arrangement: string[] | undefined, defaultRow: number) => {
  if (!arrangement?.length) return { row: entries.slice(0, defaultRow), tray: entries.slice(defaultRow) };
  const end = arrangement.indexOf(BAR_END);
  const rowKeys = end < 0 ? arrangement.slice(0, defaultRow) : arrangement.slice(0, end);
  const rank = new Map(arrangement.filter((key) => key !== BAR_END).map((key, index) => [key, index]));
  const sorted = entries
    .map((entry, index) => ({ entry, rank: rank.get(entry.key) ?? arrangement.length + index }))
    .sort((p, q) => p.rank - q.rank)
    .map(({ entry }) => entry);
  const inRow = new Set(rowKeys.slice(0, BAR_MAX));
  return { row: sorted.filter((entry) => inRow.has(entry.key)), tray: sorted.filter((entry) => !inRow.has(entry.key)) };
};
