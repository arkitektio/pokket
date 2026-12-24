import type { RekuestSession } from "./client";
import type { TaskSnapshot, WireTaskEvent } from "./frames";

/**
 * Orkestrator (`rekuest/session/follow.ts`) and pokket (`lib/rekuest/session/follow.ts`) hold
 * this file word for word: change both.
 */

/** Kinds after which a task does nothing more (a LATE_REPORT after one is only an annotation). */
export const TERMINAL_KINDS = [
  "COMPLETED",
  "CANCELLED",
  "CRITICAL",
  "FAILED",
  "INTERRUPTED",
  "LOST",
  "DENIED",
] as const;

const isTerminal = (kind: string) => (TERMINAL_KINDS as readonly string[]).includes(kind);

/**
 * Hear every event of one task, from its first to the one that ends it: its own topic
 * (`task:<id>`) says what happened before it was followed, loses nothing, and says after a drop
 * what was missed. Each event comes once. The task's end stops it; so does the returned function.
 */
export const followTask = (
  session: RekuestSession,
  task: string,
  onEvent: (event: WireTaskEvent) => void,
): (() => void) => {
  const heard = new Set<string>();
  let over = false;
  let leave: (() => void) | null = null;
  const stop = () => {
    over = true;
    leave?.();
    leave = null;
  };
  const hear = (event: WireTaskEvent) => {
    if (over || heard.has(event.id)) return;
    heard.add(event.id);
    if (isTerminal(event.kind)) stop();
    onEvent(event);
  };
  leave = session.watch(`task:${task}`, {
    onData: (item) => hear(item as WireTaskEvent),
    onResync: (snapshot) => {
      const { events, task: record } = snapshot as TaskSnapshot;
      for (const event of events ?? []) hear(event);
      // Over, though none of the events says so.
      if (!over && record?.is_done) {
        hear({
          id: `end-${record.id}`,
          task: record.id,
          kind: isTerminal(record.latest_event_kind) ? record.latest_event_kind : "COMPLETED",
          created_at: record.finished_at ?? record.updated_at,
        });
      }
    },
  });
  return stop;
};
