/**
 * A plan made on the calendar goes on to the implementation's page, whose
 * form takes the arguments: the time, how long, and when to remind ride
 * along in its address.
 */
import type { AssignSchedule } from "@/lib/rekuest/assign/useAssignAction";

export type PlanParams = { notBefore?: string; minutes?: string; remind?: string };

/** `/implementations/{id}` planned for `at`, `minutes` long, reminding `remind` seconds before (null: the server's default). */
export const planRoute = (implementation: string, at: Date, minutes: number, remind: number | null) => {
  // By hand: React Native's URLSearchParams lacks most of its methods.
  const parts = [`notBefore=${encodeURIComponent(at.toISOString())}`, `minutes=${minutes}`];
  if (remind != null) parts.push(`remind=${remind}`);
  return `/implementations/${implementation}?${parts.join("&")}`;
};

/** The schedule the address carries; null when it names no valid time. */
export const scheduleOfParams = (params: PlanParams): AssignSchedule | null => {
  if (!params.notBefore) return null;
  const at = Date.parse(params.notBefore);
  if (Number.isNaN(at)) return null;
  const minutes = Number(params.minutes);
  const remind = params.remind == null || params.remind === "" ? NaN : Number(params.remind);
  return {
    notBefore: new Date(at).toISOString(),
    ...(Number.isFinite(minutes) && minutes > 0 ? { durationSeconds: Math.round(minutes * 60) } : {}),
    ...(Number.isFinite(remind) && remind >= 0 ? { remindBeforeSeconds: Math.round(remind) } : {}),
  };
};
