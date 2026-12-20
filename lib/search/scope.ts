import { MODULE_CATALOG, type ModuleDecl, moduleByKey, moduleForPath } from "../modules/catalog";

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
