import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { Easing, FadeInDown, LinearTransition, ReduceMotion, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

/**
 * The app's motion vocabulary, in one place so everything moves alike: the
 * dock, the place switcher, sheets, list rows. Springs, not durations, so a
 * motion interrupted halfway carries its speed into the next one.
 *
 * Every animation follows the system's Reduce Motion setting
 * (`ReduceMotion.System`): with it on, things are simply where they end up.
 */

/** Presses: quick and settled, no bounce back past where it rests. */
export const SPRING_PRESS: WithSpringConfig = { damping: 30, stiffness: 500, mass: 0.6, reduceMotion: ReduceMotion.System };

/** Things that come and go — the switcher out of the dock, a sheet. */
export const SPRING_SHEET: WithSpringConfig = { damping: 24, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };

/** Something sliding between places — the dock's place chip, a highlight. */
export const SPRING_SLIDE: WithSpringConfig = { damping: 20, stiffness: 240, mass: 0.8, reduceMotion: ReduceMotion.System };

/** How far a pressed thing gives. */
export const PRESS_SCALE = 0.96;

/**
 * The palette growing out of the search field, and shrinking back into it —
 * orkestrator's `usePaletteGrow`, same curves, same times.
 */
export const GROW: WithTimingConfig = { duration: 260, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };
export const SHRINK: WithTimingConfig = { duration: 180, easing: Easing.bezier(0.32, 0, 0.67, 0), reduceMotion: ReduceMotion.System };

/** Rows arriving one after another, as orkestrator's `.grid-enter`: each this much after the last, up to `STAGGER_MAX`. */
const STAGGER_MS = 25;
const STAGGER_MAX = 12;

/** A row or card rising into place, the `index`th of its list. */
export const enterRise = (index = 0) =>
  FadeInDown.springify()
    .damping(18)
    .stiffness(220)
    .delay(Math.min(index, STAGGER_MAX) * STAGGER_MS)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })
    .reduceMotion(ReduceMotion.System);

/** Rows that move when one is added or removed above them. */
export const layoutSpring = LinearTransition.springify().damping(22).stiffness(240).reduceMotion(ReduceMotion.System);

/** The lightest tap, for presses that open something. */
export const tapHaptic = () => {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
};

/** A choice changing — a place picked, a tab switched. */
export const selectHaptic = () => {
  if (Platform.OS === 'web') return;
  void Haptics.selectionAsync().catch(() => undefined);
};
