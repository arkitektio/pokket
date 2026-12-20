import type { CallStructure } from "@/lib/lovekit/call/structures";
import { showDetail } from "@/lib/navigation";
import type { ObjectActionFragment } from "@/lib/rekuest/api/graphql";
import * as React from "react";
import { toast } from "sonner-native";
import { actionRoute, runOrAsk } from "./runOrAsk";
import { useAssign } from "./useAssignAction";

/**
 * Run an action on the object on show: at once when the object is all it
 * takes (then its task opens), else its form, with the object filled in.
 */
export const useRunOn = (object: CallStructure) => {
  const { run, assigning } = useAssign();
  const pick = React.useCallback(
    async (action: ObjectActionFragment, onDone?: () => void) => {
      const decision = runOrAsk(action.args, object);
      if (decision.kind === "run") {
        try {
          const task = await run({ action: action.id }, decision.args);
          onDone?.();
          showDetail(`/tasks/${task.id}`);
        } catch (e) {
          toast.error(`Could not run ${action.name}: ${e instanceof Error ? e.message : String(e)}`);
        }
        return;
      }
      // It takes more than the object (or the object differently): its form sorts that out.
      onDone?.();
      showDetail(actionRoute(action.id, decision.kind === "ask" ? { on: object } : undefined));
    },
    [object, run],
  );
  return { pick, assigning: !!assigning };
};
