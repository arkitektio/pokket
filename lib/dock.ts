import { usePathname } from "expo-router";
import * as React from "react";
import { Keyboard, Platform } from "react-native";
import { create } from "zustand";

/** The dock's own height, without the safe area under it. */
export const DOCK_HEIGHT = 60;
/** Space around it: above (from the page) and below (to the safe area). */
export const DOCK_MARGIN = 8;

/** Where the dock is on screen, in window coordinates. */
export type DockRect = { x: number; y: number; width: number; height: number };

type DockState = {
  /** Measured by the dock itself; search grows out of it, and shrinks back into it. */
  rect: DockRect | null;
  /** On Home: the module whose page is swiped to, which the dock names. `null` is Home's own first page. */
  shownKey: string | null;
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
  setRect: (rect) => set({ rect }),
  setShownKey: (shownKey) => set({ shownKey }),
}));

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
