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

/**
 * The one kind of thing a page is about, so its search looks for that only:
 * datasets on the dataset pages, a kind's things on that kind's page. The
 * longest matching route wins; anything else searches its module.
 */
export type SearchType = { key: SearchTypeKey; label: string; kindId?: string };

export type SearchTypeKey =
  | "arraydatasets"
  | "lenses"
  | "folders"
  | "files"
  | "scenes"
  | "tabledatasets"
  | "charts"
  | "annotations"
  | "entities"
  | "entitykinds"
  | "kindentities"
  | "protocols"
  | "storages";

const TYPES: { prefix: string; key: SearchTypeKey; label: string }[] = [
  { prefix: "/mikro/arraydatasets", key: "arraydatasets", label: "Datasets" },
  { prefix: "/mikro/lenses", key: "lenses", label: "Lenses" },
  { prefix: "/mikro/folders", key: "folders", label: "Folders" },
  { prefix: "/mikro/files", key: "files", label: "Files" },
  { prefix: "/mikro/scenes", key: "scenes", label: "Scenes" },
  { prefix: "/mikro/tabledatasets", key: "tabledatasets", label: "Tables" },
  { prefix: "/mikro/charts", key: "charts", label: "Charts" },
  { prefix: "/mikro/annotations", key: "annotations", label: "Annotations" },
  { prefix: "/mikro/entities", key: "entities", label: "Things" },
  { prefix: "/mikro/entitykinds", key: "entitykinds", label: "Kinds" },
  { prefix: "/mikro/protocols", key: "protocols", label: "Protocols" },
  { prefix: "/mikro/storages", key: "storages", label: "Storages" },
];

export const searchTypeFor = (path: string): SearchType | null => {
  const clean = pathOf(path);
  // One kind's page (its table or its schema) searches the things of that kind.
  const kind = clean.match(/^\/mikro\/entitykinds\/(?:schema\/)?([^/]*\d[^/]*)$/);
  if (kind) return { key: "kindentities", label: "This kind", kindId: kind[1] };
  const found = TYPES.filter(({ prefix }) => clean === prefix || clean.startsWith(`${prefix}/`)).sort(
    (a, b) => b.prefix.length - a.prefix.length,
  )[0];
  return found ? { key: found.key, label: found.label } : null;
};
