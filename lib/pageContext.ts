import { usePathname } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import * as React from "react";

/**
 * What a detail page offers about the thing it shows, for search to list
 * first while it is the page on show: "Show derived" on a dataset, Lineage
 * on an entity, the folder it is in. A link opens a page over this one; a
 * `run` does something here.
 */
export type PageAction = {
  key: string;
  label: string;
  /** Its word in the dock ("New" for "New Brain"); else derived (`shortLabel`). */
  short?: string;
  description?: string;
  icon?: LucideIcon;
  /** Opened over the page (back returns to it). */
  route?: string;
  run?: () => void;
  /** Running now (a mutation in flight): a spinner in its place. */
  busy?: boolean;
  /** Offered but not possible now (greyed). */
  disabled?: boolean;
  /** Undoes or removes something (Delete, Revoke): drawn in red, last. The page asks before it acts. */
  destructive?: boolean;
};

export type PageContext = {
  /** What it is ("Dataset", "Entity"): the section's name in search. */
  kind: string;
  title?: string | null;
  actions: PageAction[];
};

type Listener = () => void;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** By the page's own path. Search opens over every page, so focus cannot say whose it is: the path can. */
const contexts = new Map<string, { owner: string; context: PageContext }[]>();

/** Put `owner`'s context for `path` (null: take it away). The page opened last at a path speaks for it; an earlier one is still there under it. */
const put = (path: string, owner: string, context: PageContext | null) => {
  const held = contexts.get(path) ?? [];
  const at = held.findIndex((entry) => entry.owner === owner);
  if (!context && at < 0) return;
  const next = !context ? held.filter((entry) => entry.owner !== owner) : at < 0 ? [...held, { owner, context }] : held.map((entry, i) => (i === at ? { owner, context } : entry));
  if (next.length) contexts.set(path, next);
  else contexts.delete(path);
  emit();
};

const signatureOf = (context: PageContext | null) =>
  context
    ? JSON.stringify([context.kind, context.title, context.actions.map((a) => [a.key, a.label, a.short, a.description, a.route, !!a.run, !!a.busy, !!a.disabled, !!a.destructive])])
    : "";

/**
 * Tell search what this page offers, for as long as it is mounted. Kept
 * under the path the page was opened at (the one on show then), so a page
 * pushed over it never takes it, and search reads the one on show.
 */
export const usePageContext = (context: PageContext | null) => {
  const pathname = usePathname();
  const [own] = React.useState(pathname);
  const owner = React.useId();
  const latest = React.useRef(context);
  React.useEffect(() => {
    latest.current = context;
  });
  const signature = signatureOf(context);
  React.useEffect(() => {
    const now = latest.current;
    if (!now) {
      put(own, owner, null);
      return;
    }
    put(own, owner, {
      ...now,
      // `run` may change on every render: search calls the latest.
      actions: now.actions.map((action) =>
        action.run ? { ...action, run: () => latest.current?.actions.find((a) => a.key === action.key)?.run?.() } : action,
      ),
    });
  }, [own, owner, signature]);
  React.useEffect(() => () => put(own, owner, null), [own, owner]);
};

/** What the page at `pathname` offers, if it said. */
export const usePageContextOf = (pathname: string): PageContext | null => {
  const read = () => contexts.get(pathname)?.at(-1)?.context ?? null;
  return React.useSyncExternalStore(subscribe, read, read);
};
