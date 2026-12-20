/**
 * "3 days", "7 months", "1 year": a span of whole days in words, rounded to its
 * largest unit past a month (orkestrator's, which date-fns words; pokket has no date-fns).
 */
export const spanLabel = (days: number): string => {
  const d = Math.abs(Math.round(days));
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (d < 30) return plural(d, "day");
  if (d < 365) return plural(Math.max(1, Math.round(d / 30.4375)), "month");
  return plural(Math.max(1, Math.round(d / 365.25)), "year");
};
