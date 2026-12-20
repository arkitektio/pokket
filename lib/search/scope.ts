import { MODULE_CATALOG, type ModuleDecl, moduleByKey, moduleForPath, pathOf } from "../modules/catalog";

/**
 * What search looks through, from where it was opened:
 * - everything, from Home's own first page;
 * - a module, from its page on Home or any page of it;
 * - a page, from a detail page that said what it offers (`usePageContext`):
 *   that first, then its module.
 */
export type SearchScope =
  | { kind: "everything" }
  | { kind: "module"; module: ModuleDecl }
  | { kind: "page"; module: ModuleDecl | null };

export const searchScope = (path: string, shownKey: string | null, hasPage: boolean): SearchScope => {
  if (path === "/") {
    const shown = shownKey ? moduleByKey(shownKey) : undefined;
    return shown && shown.key !== "home" ? { kind: "module", module: shown } : { kind: "everything" };
  }
  const found = moduleForPath(path, MODULE_CATALOG);
  const module = found && found.key !== "home" ? found : null;
  if (hasPage) return { kind: "page", module };
  return module ? { kind: "module", module } : { kind: "everything" };
};

/** The pages a module lists in its navigation: its lists and homes, never one thing's page. */
const LISTED = new Set(MODULE_CATALOG.flatMap((module) => [pathOf(module.route), ...module.navLinks.map((link) => pathOf(link.route))]));

/**
 * Whether the page at `path` shows one thing (a dataset, a task, a thread):
 * not a listed page, and its last part names something (an id has a digit).
 * Its search starts with what can be done there, and its dock lays that out.
 */
export const isDetailPath = (path: string) => {
  const clean = pathOf(path);
  if (clean === "/" || LISTED.has(clean)) return false;
  const last = clean.split("/").filter(Boolean).pop() ?? "";
  return clean.split("/").filter(Boolean).length >= 2 && /\d/.test(last);
};
