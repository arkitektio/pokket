import { Platform } from "react-native";

/** How long a sheet (a Modal) takes to leave the screen. */
const LEAVING_MS = 400;

/**
 * Run `then` after a sheet that was just closed is gone: iOS presents one
 * sheet at a time, so what opens another (sharing, a dialog, a picker) would
 * not show, or leave with the first. Android has no such limit.
 */
export const onceSheetGone = (then: () => void) => {
  if (Platform.OS === "ios") setTimeout(then, LEAVING_MS);
  else then();
};
