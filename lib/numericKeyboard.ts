import { type KeyboardTypeOptions, Platform } from "react-native";

/**
 * The keyboard for a number that may be negative. iOS's number pads have no
 * minus, this one has; Android's `decimal-pad` refuses a minus outright, its
 * `numeric` takes the sign and the decimal both.
 */
export const SIGNED_KEYBOARD: KeyboardTypeOptions = Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";

/** The keyboard for a number, by whether it is whole and what it is at least: the plain pads only when it cannot be negative. */
export const numericKeyboard = ({ whole = false, min }: { whole?: boolean; min?: number | null }): KeyboardTypeOptions =>
  min == null || min < 0 ? SIGNED_KEYBOARD : whole ? "number-pad" : "decimal-pad";
