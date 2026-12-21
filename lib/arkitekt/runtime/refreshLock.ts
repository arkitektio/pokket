/**
 * One refresh at a time per login, across everything in this JS runtime that
 * spends refresh tokens: the provider, a profile switch, the timeline's
 * background backup.
 *
 * Refresh tokens rotate on use, and lok takes a spent one coming back as a
 * leak and revokes the whole login. Two refreshers that each coalesce only
 * their own callers can still send the same refresh token side by side; this
 * queues them instead. Whoever goes second must read the stored token again
 * once inside: the first has usually just refreshed it, and the second then
 * has nothing to do.
 */
const queues = new Map<string, Promise<unknown>>();

export const withRefreshLock = <T>(key: string, run: () => Promise<T>): Promise<T> => {
  const before = queues.get(key) ?? Promise.resolve();
  const mine = before.catch(() => undefined).then(run);
  const settled = mine.catch(() => undefined);
  queues.set(key, settled);
  void settled.then(() => {
    if (queues.get(key) === settled) queues.delete(key);
  });
  return mine;
};
