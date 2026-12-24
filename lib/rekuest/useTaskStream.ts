import type { ApolloClient } from "@apollo/client";
import * as React from "react";
import { useService } from "../arkitekt/hooks";
import { DetailTaskDocument, ListTasksDocument, type TaskEventChangeFragment, type TaskEventKind } from "./api/graphql";
import type { RekuestSession } from "./session/client";
import { followTask } from "./session/follow";
import { toTaskChange, toTaskEventChange, type ListSnapshot, type WireTaskChange, type WireTaskEvent } from "./session/frames";
import { useRekuestSession } from "./session/hooks";
import { applyTaskChange, createTaskEventQueue } from "./taskCache";
import { isTerminalKind } from "./taskStatus";

/**
 * The organization's tasks, live, over the app's caller session on takt
 * (`lib/rekuest/session`, orkestrator's `OrgTasksUpdater`):
 *
 * - `useTaskStream`: `tasks:org`, kept in the cache while a list shows it;
 * - `useTaskFollower`: `task:<id>`, every event of a task just started here;
 * - `useTaskEvents`: the same, kept in the cache for the page that shows it;
 * - `useChildTaskStream`: `children:<task>`, a task's tree.
 *
 * The session watches each topic once however many screens use it, and drops
 * what arrives twice at a resume's seam before anyone hears it. A list carries
 * no cursor: back after a gap, the topic is resent whole (`RESYNC`), and the
 * lists are read again.
 */

type Client = ApolloClient<any>;

export const useRekuestClient = (): Client => useService("rekuest").client as Client;

const REFETCH_DEBOUNCE_MS = 750;

const debounced = (run: () => void) => {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (timeout) return;
    timeout = setTimeout(() => {
      timeout = undefined;
      run();
    }, REFETCH_DEBOUNCE_MS);
  };
  schedule.cancel = () => timeout && clearTimeout(timeout);
  return schedule;
};

type ListItem = { create?: WireTaskChange | null; event?: WireTaskEvent | null; update?: WireTaskChange | null };

const applyRows = (client: Client, rows: readonly WireTaskChange[] | undefined) =>
  client.cache.batch({ update: () => rows?.forEach((row) => applyTaskChange(client, toTaskChange(row))) });

/**
 * The organization's root tasks (`tasks:org`), kept in the cache: every event
 * is written onto its task, a new or finished task reads the lists again.
 */
export const useTaskStream = () => {
  const client = useRekuestClient();
  const session = useRekuestSession();
  React.useEffect(() => {
    const refetchLists = debounced(() => void client.refetchQueries({ include: [ListTasksDocument] }));
    const events = createTaskEventQueue(client);
    const stop = session.watch("tasks:org", {
      onData: (item) => {
        const { create, event, update } = item as ListItem;
        if (event) events.push(toTaskEventChange(event));
        // The task as it is now, after a message this feed lost.
        const ended = update ? applyTaskChange(client, toTaskChange(update)) === "ended" : false;
        // A finished task leaves the "Running" view and joins "Finished".
        if (create || ended || isTerminalKind(event?.kind as TaskEventKind | undefined)) refetchLists();
      },
      onResync: (snapshot, reason) => {
        if (reason === "new") return;
        applyRows(client, (snapshot as ListSnapshot<WireTaskChange>).rows);
        refetchLists();
      },
    });
    return () => {
      refetchLists.cancel();
      stop();
      events.flush();
    };
  }, [client, session]);
};

type Followed = { task: string; hear: (event: WireTaskEvent) => void; stop: () => void };

/**
 * `follow(task, onEvent)`: hear every event of a task, once each, until it
 * ends, this leaves, or the returned function is called (`session/follow`).
 * For a task whose assign was just answered. A rebuilt connection brings a new
 * session: what is followed moves onto it.
 */
export const useTaskFollower = () => {
  const session = useRekuestSession();
  const current = React.useRef<RekuestSession | null>(null);
  const followed = React.useRef(new Set<Followed>());

  React.useEffect(() => {
    current.current = session;
    const all = followed.current;
    for (const one of [...all]) one.stop = followTask(session, one.task, one.hear);
    return () => {
      current.current = null;
      all.forEach((one) => one.stop());
    };
  }, [session]);

  return React.useCallback((task: string, onEvent: (event: TaskEventChangeFragment) => void) => {
    const heard = new Set<string>();
    const one: Followed = {
      task,
      hear: (event) => {
        if (heard.has(event.id)) return;
        heard.add(event.id);
        if (isTerminalKind(event.kind as TaskEventKind)) followed.current.delete(one);
        onEvent(toTaskEventChange(event));
      },
      stop: () => undefined,
    };
    followed.current.add(one);
    if (current.current) one.stop = followTask(current.current, task, one.hear);
    return () => {
      one.stop();
      followed.current.delete(one);
    };
  }, []);
};

/**
 * Keep the events of the task a page shows in the cache, a child's as well as
 * a root's (`task:<id>`). `id` once the task is read: what happened since then
 * is in the topic's snapshot.
 */
export const useTaskEvents = (id: string | null) => {
  const client = useRekuestClient();
  const session = useRekuestSession();
  React.useEffect(() => {
    if (!id) return undefined;
    const events = createTaskEventQueue(client);
    const stop = followTask(session, id, (event) => events.push(toTaskEventChange(event)));
    return () => {
      stop();
      events.flush();
    };
  }, [client, session, id]);
};

/**
 * Keep a task's tree current (`children:<task>`): updates move their status,
 * a new task in it reads the task again (the feed carries no events).
 */
export const useChildTaskStream = (id: string) => {
  const client = useRekuestClient();
  const session = useRekuestSession();
  React.useEffect(() => {
    const refetchDetail = debounced(() => void client.refetchQueries({ include: [DetailTaskDocument] }));
    const stop = session.watch(`children:${id}`, {
      onData: (item) => {
        const change = item as { create?: WireTaskChange | null; update?: WireTaskChange | null };
        // Unknown: one whose start was not heard.
        const known = change.update ? applyTaskChange(client, toTaskChange(change.update)) : null;
        if (change.create || known === "unknown") refetchDetail();
      },
      onResync: (snapshot, reason) => {
        if (reason === "new") return;
        applyRows(client, (snapshot as ListSnapshot<WireTaskChange>).rows);
        refetchDetail();
      },
    });
    return () => {
      refetchDetail.cancel();
      stop();
    };
  }, [client, session, id]);
};
