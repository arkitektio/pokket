import { manifest } from "@/lib/constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ExpoLinking from "expo-linking";
import { APPROVED_PATH } from "./approval";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { buildArkitekt } from "../arkitekt";
import { bankServiceDefinition } from "../bank/service";
import { kuvertServiceDefinition } from "../kuvert/service";
import { lokateServiceDefinition } from "../lokate/service";
import { livekitServiceDefinition } from "../livekit/service";
import { datalayerServiceDefinition } from "../datalayer/service";
import { alpakaServiceDefinition } from "../alpaka/service";
import { lokServiceBuilder } from "../lok/service";
import { lovekitServiceDefinition } from "../lovekit/service";
import { mesh } from "../mesh/integration";
import { mikroServiceDefinition } from "../mikro/service";
import { elektroServiceDefinition } from "../elektro/service";
import { rekuestServiceDefinition } from "../rekuest/service";



let asyncStorageProvider = {
  get: async (key: string) => {
    console.log("get", key);
    return await AsyncStorage.getItem(key);
  },
  set: async (key: string, value: string) => {
    // Key only: the values are tokens and refresh tokens.
    console.log("set", key);
    return await AsyncStorage.setItem(key, value);
  },
  remove: async (key: string) => {
    console.log("remove", key);
    return await AsyncStorage.removeItem(key);
  },
};


export const nodeIDProvider = async () => {
  let nodeID = await AsyncStorage.getItem("nodeID");
  if (!nodeID) {
    nodeID = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    await AsyncStorage.setItem("nodeID", nodeID);
  }
  return nodeID;
}

/** Whether the approval page is still up: it is closed once, by whichever comes first. */
let approvalOpen = false;

/**
 * Close the approval page and come back to the app. iOS ends its auth
 * session. Android has no way to close a Custom Tab, but the tab lives in
 * the app's own task, above the app: opening the app's own link brings the
 * app back over it (its activity is `singleTask`), as a redirect would. Without
 * this the tab stayed open after approving, and going back to the app went
 * back into the browser.
 */
const closeApproval = async () => {
  if (!approvalOpen) return;
  approvalOpen = false;
  try {
    if (Platform.OS === "ios") WebBrowser.dismissAuthSession();
    else if (Platform.OS === "android") await ExpoLinking.openURL(ExpoLinking.createURL(APPROVED_PATH));
  } catch (error) {
    console.warn("Could not close the approval page", error);
  }
};

const windowPopper = {
  open: (url: string) => {
    approvalOpen = true;
    // The browser in the background; signing in goes on polling meanwhile.
    void WebBrowser.openAuthSessionAsync(url, undefined).then(
      // Closed by hand (or by `closeApproval`): nothing left to close.
      () => {
        approvalOpen = false;
      },
      () => {
        approvalOpen = false;
      },
    );
    // Closed by the sign-in once it is approved, failed or cancelled.
    return { close: closeApproval };
  },
  close: (popup: { close?: () => unknown } | null | undefined) => {
    void popup?.close?.();
  },
};

export const App = buildArkitekt({
  manifest,
  serviceBuilderMap: {
    rekuest: rekuestServiceDefinition,
    lovekit: lovekitServiceDefinition,
    mikro: mikroServiceDefinition ,
    elektro: elektroServiceDefinition,
    livekit: livekitServiceDefinition,
    kuvert: kuvertServiceDefinition,
    bank: bankServiceDefinition,
    lokate: lokateServiceDefinition,
    datalayer: datalayerServiceDefinition,
    alpaka: alpakaServiceDefinition,

  },
  selfServiceBuilder: lokServiceBuilder,
  storageProvider: asyncStorageProvider,
  windowPopper: windowPopper,
  nodeIDProvider: nodeIDProvider,
  mesh,
});



export const Guard = {
  Lok: App.Guard,
  Mikro: App.buildServiceGuard("mikro"),
  Elektro: App.buildServiceGuard("elektro"),
  Rekuest: App.buildServiceGuard("rekuest"),
  Lovekit: App.buildServiceGuard("lovekit"),
  Livekit: App.buildServiceGuard("livekit"),
  Kuvert: App.buildServiceGuard("kuvert"),
  Bank: App.buildServiceGuard("bank"),
  Lokate: App.buildServiceGuard("lokate"),
  Datalayer: App.buildServiceGuard("datalayer"),
  Alpaka: App.buildServiceGuard("alpaka"),
};

