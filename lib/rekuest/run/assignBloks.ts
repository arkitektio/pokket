import {normalizeBlokComponentTree, type BlokComponentNode} from '@arkitektio/bsx/runtime';

/**
 * Reading an action's assign blok (orkestrator's `ActionBlokRenderer`
 * helpers): which arguments it places itself (`<arg key />` one by one,
 * `<args />` the rest, narrowed by `only` / `omit`), so the host draws only
 * the others, and whether it wants the host's chrome at all.
 */

const isNode = (value: unknown): value is BlokComponentNode =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as {id?: unknown}).id === 'string' &&
  typeof (value as {component?: unknown}).component === 'string';

const rootsOf = (componentTree: unknown): BlokComponentNode[] =>
  normalizeBlokComponentTree(componentTree as unknown[] | null).roots.filter(isNode);

const keysOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((key): key is string => typeof key === 'string')
    : typeof value === 'string'
      ? value.split(/[\s,]+/).filter(Boolean)
      : [];

const propOf = (node: BlokComponentNode, key: string) => (node.props ?? []).find(prop => prop.key === key);

/** The arguments `<arg key />` places one by one: `<args />` leaves them out. */
export const argsSingled = (componentTree: unknown): Set<string> => {
  const singled = new Set<string>();
  const visit = (node: unknown): void => {
    if (!isNode(node)) return;
    const key = node.component === 'arg' ? propOf(node, 'key')?.static_value : undefined;
    if (typeof key === 'string') singled.add(key);
    if (Array.isArray(node.children)) node.children.forEach(visit);
  };
  rootsOf(componentTree).forEach(visit);
  return singled;
};

/**
 * The arguments the blok places, out of `all`. A key or a narrowing that is
 * computed is taken as placing everything: the blok knows what it draws.
 */
export const argsPlaced = (componentTree: unknown, all: readonly string[]): Set<string> => {
  const placed = new Set<string>(argsSingled(componentTree));
  const visit = (node: unknown): void => {
    if (!isNode(node)) return;
    if (node.component === 'arg' && propOf(node, 'key') && typeof propOf(node, 'key')?.static_value !== 'string') {
      all.forEach(key => placed.add(key));
    }
    if (node.component === 'args') {
      const only = propOf(node, 'only');
      const omit = propOf(node, 'omit');
      const computed = (found: typeof only) => found !== undefined && found.static_value === undefined;
      if (computed(only) || computed(omit)) all.forEach(key => placed.add(key));
      else {
        const left = new Set(keysOf(omit?.static_value));
        (only ? keysOf(only.static_value) : all).filter(key => !left.has(key)).forEach(key => placed.add(key));
      }
    }
    if (Array.isArray(node.children)) node.children.forEach(visit);
  };
  rootsOf(componentTree).forEach(visit);
  return placed;
};

/** `<args />`'s narrowing as the host draws it: only these, not those, and not the ones placed one by one. */
export const argsShown = (
  all: readonly string[],
  singled: ReadonlySet<string>,
  options?: {only?: readonly string[]; omit?: readonly string[]},
): string[] => {
  const omit = new Set(options?.omit ?? []);
  return (options?.only ? all.filter(key => options.only?.includes(key)) : all).filter(key => !omit.has(key) && !singled.has(key));
};

/**
 * Whether the blok starts the run itself (`assign.start()` anywhere) or asks
 * for no chrome (`<Blok chrome="none">`): the host then shows no start of its own.
 */
export const blokStarts = (componentTree: unknown): boolean => {
  const roots = rootsOf(componentTree);
  if ((roots[0]?.props ?? []).some(prop => prop.key === 'chrome' && prop.static_value === 'none')) return true;
  const calls = (value: unknown): boolean => {
    if (!value || typeof value !== 'object') return false;
    const record = value as {operation?: unknown};
    if (record.operation === 'assign.start') return true;
    return Object.values(value as Record<string, unknown>).some(child =>
      Array.isArray(child) ? child.some(calls) : calls(child),
    );
  };
  const visit = (node: unknown): boolean =>
    isNode(node) && ((node.props ?? []).some(prop => calls(prop)) || (Array.isArray(node.children) && node.children.some(visit)));
  return roots.some(visit);
};
