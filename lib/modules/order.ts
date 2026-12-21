import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const KEY = "pokket.moduleOrder";
/** Its own key, so an order stored before modules could be turned off loads as it was. */
const OFF_KEY = "pokket.modulesOff";

/** Modules that cannot be turned off: Home itself, and Settings, where they are turned back on. */
export const ALWAYS_ON: ReadonlySet<string> = new Set(["home", "settings"]);

export const canTurnOff = (key: string) => !ALWAYS_ON.has(key);

type OrderState = {
  /** Module keys in the order you put them; `null` is the catalog's own order. */
  order: string[] | null;
  /** Module keys you turned off; every other one is on, modules new since too. */
  off: string[];
  setOrder: (order: string[] | null) => void;
  setOn: (key: string, on: boolean) => void;
  /** The catalog's order, every module on. */
  reset: () => void;
};

/**
 * A list of module keys as stored: anything else (nothing, broken JSON, an
 * older shape) is `null`, so what was stored never stops the app loading.
 */
export const parseKeys = (stored: string | null | undefined): string[] | null => {
  if (!stored) return null;
  try {
    const keys: unknown = JSON.parse(stored);
    return Array.isArray(keys) && keys.every((key) => typeof key === "string") ? keys : null;
  } catch {
    return null;
  }
};

/** `off` with `key` turned on or off (never one of `ALWAYS_ON`). */
export const toggleOff = (off: readonly string[], key: string, on: boolean): string[] => {
  const rest = off.filter((other) => other !== key);
  return on || !canTurnOff(key) ? rest : [...rest, key];
};

/** Whether a module is on: everything is, unless turned off. */
export const isModuleOn = (key: string, off: readonly string[]) => !canTurnOff(key) || !off.includes(key);

/** The modules that are on, in their order. */
export const onlyOn = <T extends { key: string }>(items: readonly T[], off: readonly string[]): T[] =>
  off.length ? items.filter((item) => isModuleOn(item.key, off)) : [...items];

/**
 * The order of the modules, as you sorted them (in Settings), and which of
 * them are on: kept on the phone, and the same for the pager, its chips,
 * the sidebar and search's places.
 */
export const useModuleOrder = create<OrderState>((set, get) => ({
  order: null,
  off: [],
  setOrder: (order) => {
    set({ order });
    (order
      ? AsyncStorage.setItem(KEY, JSON.stringify(order))
      : AsyncStorage.removeItem(KEY)
    ).catch(() => undefined);
  },
  setOn: (key, on) => {
    const off = toggleOff(get().off, key, on);
    set({ off });
    (off.length
      ? AsyncStorage.setItem(OFF_KEY, JSON.stringify(off))
      : AsyncStorage.removeItem(OFF_KEY)
    ).catch(() => undefined);
  },
  reset: () => {
    set({ order: null, off: [] });
    AsyncStorage.multiRemove([KEY, OFF_KEY]).catch(() => undefined);
  },
}));

// Loaded once; a choice made before it arrives wins.
AsyncStorage.getItem(KEY)
  .then((stored) => {
    const order = parseKeys(stored);
    if (order && !useModuleOrder.getState().order) useModuleOrder.setState({ order });
  })
  .catch(() => undefined);

AsyncStorage.getItem(OFF_KEY)
  .then((stored) => {
    const off = parseKeys(stored);
    if (off && !useModuleOrder.getState().off.length) useModuleOrder.setState({ off: off.filter(canTurnOff) });
  })
  .catch(() => undefined);

/**
 * `items` in `order`: the ones it names first, as named, then the rest in
 * their own order (a module that is new since you sorted goes last).
 */
export const sortByOrder = <T extends { key: string }>(
  items: T[],
  order: string[] | null,
): T[] => {
  if (!order?.length) return items;
  const rank = new Map(order.map((key, index) => [key, index]));
  return items
    .map((item, index) => ({
      item,
      index,
      rank: rank.get(item.key) ?? order.length + index,
    }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
};
