import * as Crypto from "expo-crypto";
import * as React from "react";
import { assignTask } from "../session/calls";
import { useRekuestSession } from "../session/hooks";
import type { Pin } from "./places";

export type Assigned = { id: string; reference?: string | null };

/**
 * A run planned for later (a scheduled task): held back until `notBefore`,
 * expected to take `durationSeconds`, reminded of ahead of time by the server.
 */
export type AssignSchedule = { notBefore: string; durationSeconds?: number; remindBeforeSeconds?: number };

/**
 * What to run: an action (any agent), one implementation of it, or an
 * interface of one agent — how a blok calls the agent it is bound to.
 */
export type AssignTarget =
  | { action: string; implementation?: string | null }
  | { implementation: string }
  | { agent: string; interface: string };

const targetInput = (target: AssignTarget) => {
  if ("agent" in target) return { agent: target.agent, interface: target.interface };
  // One or the other: naming an implementation is how an agent is chosen.
  return target.implementation ? { implementation: target.implementation } : "action" in target ? { action: target.action } : {};
};

/**
 * Assign an action, one implementation of it, or an agent's interface, over
 * the app's caller session. Resolves with the task as soon as the server names
 * it; rejects with why it refused (a `SessionRefusal`, its message a sentence),
 * which the caller shows. Sent while the session is down, it goes out once it
 * is back, if that is soon; re-sent after a drop, it is the same assign.
 */
export const useAssign = () => {
  const session = useRekuestSession();
  const [assigning, setAssigning] = React.useState(0);
  const run = React.useCallback(
    async (
      target: AssignTarget,
      args: Record<string, unknown>,
      reference: string = Crypto.randomUUID(),
      schedule?: AssignSchedule,
      dependencies?: Pin[],
    ): Promise<Assigned> => {
      setAssigning((count) => count + 1);
      try {
        const answer = await assignTask(session, {
          ...targetInput(target),
          args,
          reference,
          capture: false,
          hooks: [],
          ...(dependencies ? { dependencies } : {}),
          // `durationSeconds` and `remindBeforeSeconds` are newer than this app's schema copy; the wire takes them as `duration_seconds` and `remind_before_seconds`.
          ...(schedule
            ? ({
                notBefore: schedule.notBefore,
                durationSeconds: schedule.durationSeconds,
                ...(schedule.remindBeforeSeconds != null ? { remindBeforeSeconds: schedule.remindBeforeSeconds } : {}),
              } as { notBefore: string })
            : {}),
        });
        return { id: answer.task, reference: answer.reference };
      } finally {
        setAssigning((count) => count - 1);
      }
    },
    [session],
  );
  return { run, assigning: assigning > 0 };
};
