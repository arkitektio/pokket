const two = (value: number, digits = 2) => String(value).padStart(digits, '0');

/**
 * A moment with its milliseconds: consecutive frames are often less than a
 * second apart. By hand, as Hermes has no `fractionalSecondDigits`.
 */
export const momentText = (at: Date): string =>
  `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}.${two(at.getMilliseconds(), 3)}`;
