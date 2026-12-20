import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

const KEY = "pokket.moduleOrder";

type OrderState = {
  /** Module keys in the order you put them; `null` is the catalog's own order. */
  order: string[] | null;
  setOrder: (order: string[] | null) => void;
};

/**
 * The order of the modules, as you sorted them (in Settings): kept on the
 * phone, and the same for the pager, its chips and search's places.
 */
export const useModuleOrder = create<OrderState>((set) => ({
  order: null,
  setOrder: (order) => {
    set({ order });
    (order
      ? AsyncStorage.setItem(KEY, JSON.stringify(order))
      : AsyncStorage.removeItem(KEY)
    ).catch(() => undefined);
  },
}));

AsyncStorage.getItem(KEY)
  .then((stored) => {
    if (!stored || useModuleOrder.getState().order) return;
    const order: unknown = JSON.parse(stored);
    if (Array.isArray(order) && order.every((key) => typeof key === "string"))
      useModuleOrder.setState({ order });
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
