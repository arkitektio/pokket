import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const KEY = 'pokket.debugMode';

/**
 * Debug mode (Settings → Advanced): the raw values behind the pages — a
 * task's inputs and results as JSON, among them. Off, pages show what a
 * person reads. Kept on the phone.
 */
export const useDebugMode = create<{ debug: boolean; setDebug: (debug: boolean) => void }>((set) => ({
  debug: false,
  setDebug: (debug) => {
    set({ debug });
    (debug ? AsyncStorage.setItem(KEY, '1') : AsyncStorage.removeItem(KEY)).catch(() => undefined);
  },
}));

AsyncStorage.getItem(KEY)
  .then((stored) => {
    if (stored === '1') useDebugMode.setState({ debug: true });
  })
  .catch(() => undefined);
