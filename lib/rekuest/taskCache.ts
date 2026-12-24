import type { ApolloClient } from "@apollo/client";
import {
  LogLevel,
  TaskChangeFragment,
  TaskEventChangeFragment,
  TaskEventFragment,
  TaskEventFragmentDoc,
  TaskEventKind,
} from "./api/graphql";
import { isTerminalKind } from "./taskStatus";

/**
 * Merging the thin subscription deltas into the normalized cache — a port of
 * orkestrator's `rekuest/lib/taskCache.ts`. Deltas carry scalar ids only, so
 * whatever shows a task (a row, the detail page) re-renders from the Task
 * entity without a refetch.
 */

type Client = ApolloClient<any>;

const levelOf = (kind: TaskEventKind): LogLevel =>
  kind === TaskEventKind.Failed || kind === TaskEventKind.Critical ? LogLevel.Error : LogLevel.Info;

/** A delta as the `TaskEvent` shape the queries read. */
const toEvent = (e: TaskEventChangeFragment): TaskEventFragment & { __typename: "TaskEvent" } => ({
  __typename: "TaskEvent",
  id: e.id,
  kind: e.kind,
  level: levelOf(e.kind),
  message: e.message ?? null,
  progress: e.progress ?? null,
  returns: e.returns ?? null,
  createdAt: e.createdAt,
});

/** How many events a stored `events` variant holds (its `pagination.limit`); none: all of them. */
const eventWindowOf = (storeFieldName: string): number | undefined => {
  const match = /"pagination":\{[^}]*"limit":(\d+)/.exec(storeFieldName);
  return match ? Number(match[1]) : undefined;
};

/**
 * Prepend an event to its task's `events` (every stored variant: a row's
 * newest three and the detail page's log, each kept to its size) and move its status on. Tasks not
 * in the cache are skipped: nothing shows them.
 */
export const writeTaskEventToCache = (client: Client, e: TaskEventChangeFragment) => {
  const cache = client.cache;
  const id = cache.identify({ __typename: "Task", id: e.task });
  if (!id) return;
  const eventRef = cache.writeFragment({ fragment: TaskEventFragmentDoc, data: toEvent(e) });
  if (!eventRef) return;

  cache.modify({
    id,
    fields: {
      events(existing, { readField, storeFieldName }) {
        const list = Array.isArray(existing) ? existing : [];
        if (list.some((ref) => readField("id", ref) === e.id)) return list;
        const next = [eventRef, ...list];
        const size = eventWindowOf(storeFieldName);
        return size !== undefined && next.length > size ? next.slice(0, size) : next;
      },
      // A late event does not undo a terminal state.
      latestEventKind: (prev: TaskEventKind) =>
        e.kind === TaskEventKind.Log || (isTerminalKind(prev) && !isTerminalKind(e.kind)) ? prev : e.kind,
      isDone: (prev: boolean) => prev || isTerminalKind(e.kind),
      finishedAt: (prev: string | null) => (isTerminalKind(e.kind) ? e.createdAt : prev),
    },
  });
};

const EVENT_FLUSH_MS = 50;

/** Collects events and writes them together: one broadcast however fast a task reports. */
export const createTaskEventQueue = (client: Client) => {
  let pending: TaskEventChangeFragment[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const batch = pending;
    pending = [];
    if (batch.length === 0) return;
    client.cache.batch({ update: () => batch.forEach((event) => writeTaskEventToCache(client, event)) });
  };
  return {
    push: (event: TaskEventChangeFragment) => {
      pending.push(event);
      timer ??= setTimeout(flush, EVENT_FLUSH_MS);
    },
    flush,
  };
};

/**
 * Move a task's hot scalars to what a change says; an ended task stays ended.
 * Answers whether the cache knew the task, and `"ended"` when this change is
 * what says it is over.
 */
export const applyTaskChange = (client: Client, change: TaskChangeFragment): "unknown" | "known" | "ended" => {
  let was: boolean | undefined;
  client.cache.modify({
    id: client.cache.identify({ __typename: "Task", id: change.id }),
    fields: {
      latestEventKind: (prev: TaskEventKind) =>
        isTerminalKind(prev) && !isTerminalKind(change.latestEventKind) ? prev : change.latestEventKind,
      latestInstructKind: (prev) => change.latestInstructKind ?? prev,
      isDone: (prev: boolean) => {
        was = prev;
        return prev || change.isDone;
      },
      finishedAt: (prev: string | null) => change.finishedAt ?? prev,
    },
  });
  if (was === undefined) return "unknown";
  return !was && change.isDone ? "ended" : "known";
};
