import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme as useSystemScheme } from 'react-native';
import { create } from 'zustand';
import type { ColorScheme } from './brandTokens';

const KEY = 'pokket.appearance';

/** What the user chose, as orkestrator's ColorModeField: `system` follows the phone, and changes with it. */
export type Appearance = 'light' | 'dark' | 'system';

const isAppearance = (value: unknown): value is Appearance => value === 'light' || value === 'dark' || value === 'system';

/** Settings → Appearance, kept on the phone. The phone's until chosen otherwise, as orkestrator. */
export const useAppearance = create<{ appearance: Appearance; setAppearance: (appearance: Appearance) => void }>((set) => ({
  appearance: 'system',
  setAppearance: (appearance) => {
    set({ appearance });
    AsyncStorage.setItem(KEY, appearance).catch(() => undefined);
  },
}));

AsyncStorage.getItem(KEY)
  .then((stored) => {
    if (isAppearance(stored)) useAppearance.setState({ appearance: stored });
  })
  .catch(() => undefined);

/** The scheme the app is painted in now: the choice, with `system` read from the phone. */
export const resolveScheme = (appearance: Appearance, system: string | null | undefined): ColorScheme =>
  appearance === 'system' ? (system === 'light' ? 'light' : 'dark') : appearance;

export const useScheme = (): ColorScheme => {
  const appearance = useAppearance((state) => state.appearance);
  const system = useSystemScheme();
  return resolveScheme(appearance, system);
};
