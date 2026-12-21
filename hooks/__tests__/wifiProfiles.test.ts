import { describe, expect, it, jest } from "@jest/globals";
import { type WifiProfile, wifiProfileKey, withWifiProfile } from "../useWifiProfiles";

jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined } }));

const home: WifiProfile = { type: "standard", ssid: "Home" };
const uni: WifiProfile = { type: "eduroam", ssid: "eduroam", universityId: "u1" };

describe("withWifiProfile", () => {
  it("adds one, and takes the place of the same one", () => {
    expect(withWifiProfile([home], uni)).toEqual([home, uni]);
    expect(withWifiProfile([home, uni], { ...uni, password: "new" })).toEqual([home, { ...uni, password: "new" }]);
  });

  it("replaces the one it was edited from, also under another name", () => {
    expect(withWifiProfile([home, uni], { type: "standard", ssid: "Attic" }, wifiProfileKey(home))).toEqual([uni, { type: "standard", ssid: "Attic" }]);
  });
});
