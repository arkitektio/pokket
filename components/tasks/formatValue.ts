// Type-only: the generated module brings Apollo's hooks along, which tests (and this) do not need.
import type { PortKind } from '@/lib/rekuest/api/graphql';

export type Port = {
  key: string;
  label?: string | null;
  kind: PortKind;
  identifier?: string | null;
  /** What it holds: a list's item, a dict's value, a union's variants, a model's fields. */
  children?: readonly (Port | null)[] | null;
};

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


const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** A port's children, without the gaps. */
export const childrenOf = (port?: Port): Port[] => (port?.children ?? []).filter((child): child is Port => !!child);

/**
 * The variant of a union a value is, as far as the value tells: a structure
 * by its identifier, anything else by its shape. The first that fits.
 */
export const variantFor = (port: Port, value: unknown): Port | undefined => {
  const variants = childrenOf(port);
  const identifier = isRecord(value) && typeof value.__identifier === 'string' ? value.__identifier : null;
  const fits = (kind: string): boolean => {
    if (Array.isArray(value)) return kind === 'LIST';
    if (isRecord(value)) return kind === 'MODEL' || kind === 'DICT' || kind === 'STRUCTURE';
    if (typeof value === 'number') return kind === 'INT' || kind === 'FLOAT' || kind === 'STRUCTURE';
    if (typeof value === 'boolean') return kind === 'BOOL';
    return kind === 'STRING' || kind === 'ENUM' || kind === 'DATE' || kind === 'QUANTITY' || kind === 'STRUCTURE';
  };
  return (
    (identifier ? variants.find((variant) => variant.identifier === identifier) : undefined) ??
    variants.find((variant) => variant.kind !== 'STRUCTURE' && fits(variant.kind)) ??
    variants.find((variant) => fits(variant.kind))
  );
};

/**
 * The structure a value names, for showing it: a wrapped `{ __identifier,
 * object }` whatever its id looks like, or a bare id on a structure or memory
 * structure port.
 */
export const structureOf = (value: unknown, port?: Port): { identifier: string; id: string } | null => {
  const isId = (id: unknown): id is string | number => (typeof id === 'string' && id !== '') || typeof id === 'number';
  if (isRecord(value)) {
    const { __identifier, object } = value;
    return typeof __identifier === 'string' && __identifier && isId(object) ? { identifier: __identifier, id: String(object) } : null;
  }
  if ((port?.kind === 'STRUCTURE' || port?.kind === 'MEMORY_STRUCTURE') && port.identifier && isId(value)) {
    return { identifier: port.identifier, id: String(value) };
  }
  return null;
};
