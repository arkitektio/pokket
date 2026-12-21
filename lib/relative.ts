/** "3 days ago", "in 2 hours": a date said the way a list says it. */
export const relative = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return '';
  // By hand: Hermes, the phone's engine, has no `Intl.RelativeTimeFormat`.
  const units: [string, number][] = [
    ['year', 365 * 864e5],
    ['month', 30 * 864e5],
    ['week', 7 * 864e5],
    ['day', 864e5],
    ['hour', 36e5],
    ['minute', 6e4],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(ms) < size) continue;
    const count = Math.round(Math.abs(ms) / size);
    const span = `${count} ${unit}${count === 1 ? '' : 's'}`;
    return ms < 0 ? `${span} ago` : `in ${span}`;
  }
  return 'just now';
};
