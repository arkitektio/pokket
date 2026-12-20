/** When a run starts: now, or held back until a time (a planned task). */
export type RunWhen = { kind: "now" } | { kind: "later"; at: Date };

/** In an hour, to the minute. */
export const inAnHour = (now: Date): Date => {
  const at = new Date(now.getTime() + 60 * 60 * 1000);
  at.setSeconds(0, 0);
  return at;
};

/** Tomorrow at nine in the morning, local time. */
export const tomorrowMorning = (now: Date): Date => {
  const at = new Date(now);
  at.setDate(at.getDate() + 1);
  at.setHours(9, 0, 0, 0);
  return at;
};

/** A time that has passed would run at once: only a time ahead is a plan. */
export const isAhead = (at: Date, now: Date): boolean => at.getTime() > now.getTime();

/** "today 14:30", "tomorrow 09:00", else the date and time. */
export const whenLabel = (at: Date, now: Date): string => {
  const time = at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (at.toDateString() === now.toDateString()) return `today ${time}`;
  if (at.toDateString() === tomorrow.toDateString()) return `tomorrow ${time}`;
  return at.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
