// Type-only: the generated module brings Apollo's hooks along, which tests (and this) do not need.
import type { PortKind } from '@/lib/rekuest/api/graphql';

export type Port = { key: string; label?: string | null; kind: PortKind; identifier?: string | null };

/** `@mikro/image` → `image`. */
const shortIdentifier = (identifier: string) => identifier.split(/[/@]/).filter(Boolean).pop() ?? identifier;

const MAX_JSON = 400;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * A value as a person reads it. A dict or a list of them is summed up — its
 * first few plain fields, or how many there are — unless `raw` (debug mode),
 * which shows the JSON.
 */
export const formatValue = (value: unknown, port?: Port, raw = false): string => {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') {
    return port?.kind === ('STRUCTURE' as PortKind) && port.identifier ? `${shortIdentifier(port.identifier)} ${value}` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value) && value.every((v) => v === null || typeof v !== 'object')) {
    return value.map((v) => formatValue(v)).join(', ');
  }
  if (raw) {
    const json = JSON.stringify(value, null, 1);
    return json.length > MAX_JSON ? `${json.slice(0, MAX_JSON)}…` : json;
  }
  if (Array.isArray(value)) return plural(value.length, 'item');
  const entries = Object.entries(value as Record<string, unknown>);
  const plain = entries.filter(([, v]) => v === null || typeof v !== 'object');
  if (plain.length === 0) return plural(entries.length, 'field');
  const shown = plain.slice(0, 3).map(([k, v]) => `${k}: ${formatValue(v)}`);
  const more = entries.length - shown.length;
  return more > 0 ? `${shown.join(' · ')} · +${more}` : shown.join(' · ');
};

