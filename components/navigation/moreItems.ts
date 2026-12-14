import * as React from "react";

/** One entry of a header's "…" menu. */
export type MoreItem = { label: string; busy: boolean; run: () => void };

/** How an entry tells the menu it applies (an item) or no longer does (null). */
export type Report = (key: string, item: MoreItem | null) => void;

/**
 * Report an entry for as long as the caller is mounted. `run` may change on
 * every render; the menu gets one stable function that calls the latest.
 */
export function useMoreItem(report: Report, key: string, label: string, busy: boolean, run: () => void) {
  const latest = React.useRef(run);
  React.useEffect(() => {
    latest.current = run;
  });
  const fire = React.useCallback(() => latest.current(), []);
  React.useEffect(() => {
    report(key, { label, busy, run: fire });
  }, [report, key, label, busy, fire]);
  React.useEffect(() => () => report(key, null), [report, key]);
}
