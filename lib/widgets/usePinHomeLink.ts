import { widgetNative } from "@/modules/pokket-widget";
import * as React from "react";
import { Platform } from "react-native";
import { toast } from "sonner-native";
import { App } from "../app/App";
import { MODULE_CATALOG, moduleForPath, pathOf } from "../modules/catalog";
import { homeLinkFor } from "./homeLink";

/** Whether this phone can place a widget for the app: asked once, the launcher does not change under a running app. */
let canPin: boolean | null = null;
const pinnable = () => {
  if (canPin === null) {
    try {
      canPin = Platform.OS === "android" && !!widgetNative?.canPin();
    } catch {
      canPin = false;
    }
  }
  return canPin;
};

/**
 * Put a page on the phone's home screen as a widget: a button that opens it,
 * with what it is and where. Null where widgets cannot be placed (iOS, a
 * launcher that does not let apps, a build without the module).
 */
export function usePinHomeLink() {
  const profile = App.useActiveProfile();
  const pin = React.useCallback(
    ({ route, kind, title }: { route: string; kind?: string | null; title?: string | null }) => {
      const module = moduleForPath(pathOf(route), MODULE_CATALOG)?.label;
      const link = homeLinkFor({ route, kind, title, module, profile });
      try {
        if (!widgetNative?.pinLink(link)) toast.error("Your home screen does not let apps add widgets");
      } catch (error) {
        toast.error(`Could not add the widget: ${(error as Error).message}`);
      }
    },
    [profile],
  );
  return pinnable() ? pin : null;
}
