/**
 * State patches (RFC 6902 `add`, `replace`, `remove`: what an agent's state update carries) applied
 * without touching the document they apply to: only what an operation passes through is copied,
 * once per call, and everything else stays the same object. A frame of a large state costs what
 * changed in it, and a reader of an untouched part sees the same value again.
 *
 * Orkestrator (`rekuest/session/patch.ts`) and pokket (`lib/rekuest/session/patch.ts`) hold this
 * file word for word: change both.
 */

/** One operation of a state update, as the server sends it. */
export type StateOp = { op: string; path: string; value?: unknown };

type Container = Record<string, unknown> | unknown[];

const isContainer = (value: unknown): value is Container => typeof value === "object" && value !== null;

const segmentsOf = (path: string): string[] =>
  path
    .split("/")
    .slice(1)
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));

const indexIn = (list: unknown[], segment: string, last: number): number => {
  const index = segment === "-" ? list.length : Number(segment);
  if (!Number.isInteger(index) || index < 0 || index > last) throw new Error(`no index ${segment}`);
  return index;
};

const applyOp = (doc: unknown, { op, path, value }: StateOp, owned: Set<unknown>): unknown => {
  if (op !== "add" && op !== "replace" && op !== "remove") throw new Error(`no operation ${op} here`);
  if (path === "") return op === "remove" ? null : value;

  const own = (container: unknown): Container => {
    if (!isContainer(container)) throw new Error(`nothing to change at ${path}`);
    if (owned.has(container)) return container;
    const copy = Array.isArray(container) ? [...container] : { ...container };
    owned.add(copy);
    return copy;
  };

  const segments = segmentsOf(path);
  const key = segments.pop() as string;
  // Looked up first, so an operation that does not apply copies nothing.
  let found: unknown = doc;
  for (const segment of segments) {
    if (!isContainer(found) || !Object.prototype.hasOwnProperty.call(found, segment)) throw new Error(`nothing at ${path}`);
    found = (found as Record<string, unknown>)[segment];
  }
  if (!isContainer(found)) throw new Error(`nothing to change at ${path}`);
  const index = Array.isArray(found) ? indexIn(found, key, op === "add" ? found.length : found.length - 1) : 0;
  if (key === "__proto__") throw new Error("no such key");

  const root = own(doc);
  let parent = root;
  for (const segment of segments) {
    const holder = parent as Record<string, unknown>;
    const child = own(holder[segment]);
    holder[segment] = child;
    parent = child;
  }
  if (Array.isArray(parent)) {
    if (op === "add") parent.splice(index, 0, value);
    else if (op === "remove") parent.splice(index, 1);
    else parent[index] = value;
  } else if (op === "remove") {
    delete parent[key];
  } else {
    parent[key] = value;
  }
  return root;
};

/**
 * `doc` with `ops` applied in order, `doc` itself untouched. One that does not apply is dropped,
 * the rest still land. Without a document there is nothing to apply to.
 */
export const applyStateOps = <T>(doc: T | null, ops: readonly StateOp[]): T | null => {
  if (doc === null) return null;
  const owned = new Set<unknown>();
  let next: unknown = doc;
  for (const op of ops) {
    try {
      next = applyOp(next, op, owned);
    } catch (error) {
      console.warn("[rekuest] a state patch did not apply:", op, error);
    }
  }
  return next as T;
};
