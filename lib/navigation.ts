import { router, usePathname } from "expo-router";
import * as React from "react";
import { pathOf, queryOf, routeOf } from "./modules/catalog";

/**
 * Two ways to move. A place (the sidebar, search, Home's grid, a link from
 * outside) replaces the history: back never crosses places. A step inside a
 * place (a row, a "see all") is pushed, and back undoes it.
 */

/** One spelling per route (params sorted), so two can be compared. */
const spelled = (route: string) => routeOf(pathOf(route), queryOf(route));

type Listener = () => void;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

let onShow = "/";
/** Page titles by pathname, so a page popped back to keeps its own. */
const titles = new Map<string, string>();
const TITLES_KEPT = 50;
let bootedFor: string | null = null;

/** Told by the page view on every navigation: the route it shows now. */
export const setPageOnShow = (route: string) => {
  const next = spelled(route);
  if (next === onShow) return;
  onShow = next;
  emit();
};

/** Show `route` with nothing behind it. */
export const resetTo = (route: string) => {
  // Only unwind when something is pushed: each action is its own render.
  if (router.canDismiss()) router.dismissAll();
  router.replace(route as never);
};

/** Go to a place: history starts over there. The place on show does nothing. */
export const switchPlace = (route: string) => {
  if (spelled(route) === onShow) return;
  resetTo(route);
};

/** A step inside the place on show: back returns to where it was taken from. */
export const showPage = (route: string) => {
  if (spelled(route) === onShow) return;
  router.push(route as never);
};

/** Push a detail over the page on show. */
export const showDetail = (route: string) => {
  router.push(route as never);
};

/** Called by `NavigationBoot` once an organization's page view is up. */
export const setBootedFor = (profileId: string) => {
  bootedFor = profileId;
  titles.clear();
  emit();
};

/**
 * The organization the page view was last reset for. A link opened before
 * it matches the active one would be wiped by the reset still to come.
 */
export const useBootedFor = () =>
  React.useSyncExternalStore(subscribe, () => bootedFor, () => bootedFor);

/** A page names itself (a thread's subject): what a call or chat about it is called. */
export const usePageTitle = (title: string | null | undefined) => {
  // The path it was opened at: a page pushed over it changes the one on show,
  // and must not be given this one's name.
  const onShowNow = usePathname();
  const [pathname] = React.useState(onShowNow);
  React.useEffect(() => {
    if (!title || titles.get(pathname) === title) return;
    titles.delete(pathname);
    titles.set(pathname, title);
    if (titles.size > TITLES_KEPT) titles.delete(titles.keys().next().value!);
    emit();
  }, [title, pathname]);
};

const pageTitle = () => titles.get(pathOf(onShow)) ?? null;

/** The title the page at `pathname` gave itself (`usePageTitle`), once it did. */
export const usePageTitleOf = (pathname: string): string | null => {
  const read = () => titles.get(pathname) ?? null;
  return React.useSyncExternalStore(subscribe, read, read);
};

/** The route on show, and its page's own title when it gave one. */
export const usePageOnShow = () => {
  const route = React.useSyncExternalStore(subscribe, () => onShow, () => onShow);
  const title = React.useSyncExternalStore(subscribe, pageTitle, pageTitle);
  return { route, title };
};

let pending: (() => void) | null = null;

/**
 * Close the screen on top (search) and, once the app frame has focus again,
 * run `then` there. Navigating from the closing screen itself would act on
 * the ROOT stack — a `replace` there swaps the search for a second copy of the
 * whole app, which is what broke "back" and kept stacking up mounted frames.
 */
export const afterReturningToApp = (then: () => void) => {
  pending = then;
  router.back();
};

/** Called by the app frame when it (re)gains focus. */
export const runPendingNavigation = () => {
  const next = pending;
  pending = null;
  next?.();
};
