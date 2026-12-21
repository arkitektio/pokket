import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { create } from "zustand";

export type WifiProfile = {
  ssid: string;
  password?: string;
  type: "standard" | "eduroam";
  identity?: string;
  anonymousIdentity?: string;
  skipCertValidation?: boolean;
  pemCertificate?: string;
  universityId?: string;
  universityName?: string;
  universityCountry?: string;
};

const STORAGE_KEY = "wifi_configs_v2";
const OLD_KEY = "wifi_configs";

/** What tells two profiles apart: a network's name, or an eduroam login's university. */
export const wifiProfileKey = (profile: Pick<WifiProfile, "type" | "ssid" | "universityId">) =>
  profile.type === "eduroam" ? `eduroam:${profile.universityId}` : `standard:${profile.ssid}`;

/** `profiles` with `profile` in it, in place of the same one and of `replaces` (the key it was edited from). */
export const withWifiProfile = (profiles: readonly WifiProfile[], profile: WifiProfile, replaces?: string) => [
  ...profiles.filter((other) => ![wifiProfileKey(profile), replaces].includes(wifiProfileKey(other))),
  profile,
];

/** One list for every page: each kept its own once, and wrote it back over what another had saved. */
const useWifiStore = create<{ profiles: WifiProfile[]; loading: boolean }>(() => ({ profiles: [], loading: true }));

const read = async (): Promise<WifiProfile[]> => {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (stored) return JSON.parse(stored);
  // Kept before eduroam was: networks only.
  const old = await AsyncStorage.getItem(OLD_KEY);
  if (!old) return [];
  const migrated = (JSON.parse(old) as { ssid: string; password?: string }[]).map(
    ({ ssid, password }): WifiProfile => ({ ssid, password, type: "standard" }),
  );
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
  return migrated;
};

let loaded: Promise<void> | null = null;
const load = () => {
  loaded ??= read()
    .then((profiles) => useWifiStore.setState({ profiles, loading: false }))
    .catch((error) => {
      console.error("Failed to load WiFi profiles:", error);
      useWifiStore.setState({ loading: false });
    });
  return loaded;
};

const change = async (to: (profiles: WifiProfile[]) => WifiProfile[]) => {
  await load();
  const profiles = to(useWifiStore.getState().profiles);
  useWifiStore.setState({ profiles });
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
};

const saveProfile = (profile: WifiProfile, replaces?: string) => change((profiles) => withWifiProfile(profiles, profile, replaces));

const deleteProfile = (profile: WifiProfile) =>
  change((profiles) => profiles.filter((other) => wifiProfileKey(other) !== wifiProfileKey(profile)));

export function useWifiProfiles() {
  const { profiles, loading } = useWifiStore();
  useEffect(() => {
    void load();
  }, []);
  return { profiles, loading, saveProfile, deleteProfile };
}
