import { useIsFocused, usePathname } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import * as React from "react";
import { Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { switchPlace } from "./navigation";

/** The dock's own height, without the safe area under it. */
export const DOCK_HEIGHT = 60;
/** Space around it: above (from the page) and below (to the safe area). */
export const DOCK_MARGIN = 8;

/** What the floating dock covers at the bottom of a page, without the safe area. */
export const DOCK_SPACE = DOCK_HEIGHT + DOCK_MARGIN * 2;

/** Where the dock is on screen, in window coordinates. */
export type DockRect = { x: number; y: number; width: number; height: number };

/** The one thing the page on show is for (run an action: Assign), at the dock's right. */
export type DockAction = {
  label: string;
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  /** Undoes or removes (Revoke): drawn in red, not the brand. */
  destructive?: boolean;
  run: () => void;
};

/** One choice of a filter. */
export type FilterOption = { key: string; label: string };

/**
 * A way to narrow the page's list, kept in the dock's tray (a swipe up)
 * instead of on the page. `one`: pick one of a few (the first is the
 * unfiltered one, unless `idle` names another); `many`: toggle any;
 * `sheet`: too many to lay out, a sheet of the page's picks them.
 */
export type DockFilter =
  | { kind: "one"; key: string; label: string; options: FilterOption[]; value: string; idle?: string; onChange: (key: string) => void }
  | { kind: "many"; key: string; label: string; options: FilterOption[]; values: string[]; onToggle: (key: string) => void; onClear?: () => void }
  | { kind: "sheet"; key: string; label: string; value: string | null; onOpen: () => void; onClear?: () => void };

/** Whether a filter narrows the list now. */
export const filterActive = (filter: DockFilter): boolean =>
  filter.kind === "one"
    ? filter.value !== (filter.idle ?? filter.options[0]?.key)
    : filter.kind === "many"
      ? filter.values.length > 0
      : filter.value !== null;

/** What the parts of filters that are not functions say: they are stored again only when it changes. */
export const filtersSignature = (filters: DockFilter[]) =>
  JSON.stringify(
    filters.map((f) =>
      f.kind === "one"
        ? [f.kind, f.key, f.label, f.options, f.value, f.idle ?? null]
        : f.kind === "many"
          ? [f.kind, f.key, f.label, f.options, f.values, !!f.onClear]
          : [f.kind, f.key, f.label, f.value, !!f.onClear],
    ),
  );

type DockState = {
  /** Measured by the dock itself; search grows out of it, and shrinks back into it. */
  rect: DockRect | null;
  /** On Home: the module whose page is swiped to, which the dock names. `null` is Home's own first page. */
  shownKey: string | null;
  /** A module asked for from elsewhere (search, a crumb): Home turns to its page. `n` tells two asks for one module apart. */
  moduleAsked: { key: string | null; n: number } | null;
  /** The focused page's action, and which mounted page it belongs to. */
  action: (DockAction & { owner: string }) | null;
  /** The focused page's filters, and which mounted page they belong to. */
  filters: { owner: string; list: DockFilter[] } | null;
  setRect: (rect: DockRect) => void;
  setShownKey: (key: string | null) => void;
};

/**
 * What the dock shares with what grows out of it and with Home's pager. Kept
 * apart from `lib/navigation`, which is about history, not about chrome.
 */
export const useDockStore = create<DockState>((set) => ({
  rect: null,
  shownKey: null,
  moduleAsked: null,
  action: null,
  filters: null,
  setRect: (rect) => set({ rect }),
  setShownKey: (shownKey) => set({ shownKey }),
}));

/**
 * Go to a module: its page on Home, which is its home (there is no other).
 * Home starts on it, or turns to it when it is already up. `null` is Home's
 * own first page.
 */
export const goToModule = (key: string | null) => {
  useDockStore.setState((state) => ({ shownKey: key, moduleAsked: { key, n: (state.moduleAsked?.n ?? 0) + 1 } }));
  switchPlace("/");
};

/**
 * Pages that bring their own bottom: a call, a chat room's composer, the
 * full-screen viewers. Everywhere else the dock is there.
 */
const NO_DOCK = [/^\/calls\/[^/]+$/, /^\/alpaka\/rooms\/[^/]+$/, /^\/mikro\/scenes\/view\//, /^\/stream\/[^/]+$/];

export const dockShownOn = (pathname: string) => !NO_DOCK.some((pattern) => pattern.test(pathname));

const useKeyboardShown = () => {
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    // iOS says so before the keyboard moves, Android only after.
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setShown(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
};

/**
 * Whether the dock stands at the bottom right now: not on a page with its own
 * bottom, and not while the keyboard is up (it would ride on top of it).
 */
export const useDockShown = () => {
  const pathname = usePathname();
  const keyboard = useKeyboardShown();
  return dockShownOn(pathname) && !keyboard;
};

/**
 * Put the page's action in the dock while the page is the one on show. The
 * pages under it in the stack stay mounted, so it follows focus, not mount:
 * a page below never keeps the slot, and the one on top never fights it.
 * `run` may change on every render; the dock calls the latest.
 */
export const useDockAction = (action: DockAction | null) => {
  const owner = React.useId();
  const focused = useIsFocused();
  const latest = React.useRef(action?.run);
  React.useEffect(() => {
    latest.current = action?.run;
  });
  const label = action?.label;
  const icon = action?.icon;
  const busy = action?.busy;
  const disabled = action?.disabled;
  const destructive = action?.destructive;
  React.useEffect(() => {
    const clear = () => {
      if (useDockStore.getState().action?.owner === owner) useDockStore.setState({ action: null });
    };
    if (!focused || !label) {
      clear();
      return;
    }
    useDockStore.setState({ action: { owner, label, icon, busy, disabled, destructive, run: () => latest.current?.() } });
    return clear;
  }, [owner, focused, label, icon, busy, disabled, destructive]);
};

/**
 * Put the page's filters in the dock's tray while it is focused. Their
 * functions may change on every render: the tray calls the latest.
 */
export const useDockFilters = (filters: DockFilter[] | null) => {
  const owner = React.useId();
  const focused = useIsFocused();
  const latest = React.useRef(filters);
  React.useEffect(() => {
    latest.current = filters;
  });
  const signature = filters?.length ? filtersSignature(filters) : "";
  React.useEffect(() => {
    const clear = () => {
      if (useDockStore.getState().filters?.owner === owner) useDockStore.setState({ filters: null });
    };
    const now = latest.current;
    if (!focused || !now?.length) {
      clear();
      return;
    }
    const find = (key: string) => latest.current?.find((f) => f.key === key);
    const list = now.map((f): DockFilter => {
      if (f.kind === "one") {
        return { ...f, onChange: (k) => { const g = find(f.key); if (g?.kind === "one") g.onChange(k); } };
      }
      if (f.kind === "many") {
        return {
          ...f,
          onToggle: (k) => { const g = find(f.key); if (g?.kind === "many") g.onToggle(k); },
          onClear: f.onClear ? () => { const g = find(f.key); if (g?.kind === "many") g.onClear?.(); } : undefined,
        };
      }
      return {
        ...f,
        onOpen: () => { const g = find(f.key); if (g?.kind === "sheet") g.onOpen(); },
        onClear: f.onClear ? () => { const g = find(f.key); if (g?.kind === "sheet") g.onClear?.(); } : undefined,
      };
    });
    useDockStore.setState({ filters: { owner, list } });
    return clear;
  }, [owner, focused, signature]);
};

/**
 * The dock floats over the page (as in a photo app: the page scrolls on under
 * it), so a scrolling page ends this far above the screen's bottom for its
 * last row to come clear of it. Pages without the dock get the safe area.
 */
export const useDockInset = () => {
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();
  return bottom + (dockShownOn(pathname) ? DOCK_SPACE : 0);
};
