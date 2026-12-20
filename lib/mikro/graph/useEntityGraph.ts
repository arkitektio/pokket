import * as React from "react";
import { toast } from "sonner-native";
import {
  type EntityGraphEdgeKind,
  type EntityGraphFragment,
  EntityGraphLineage,
  RoleDirection,
  UnfoldEntityGraphDocument,
  type UnfoldEntityGraphQuery,
  type UnfoldEntityGraphQueryVariables,
} from "../api/graphql";
import { useMikroClient } from "../media/useMediaUrl";
import { type EntityGraphState, foldEntityGraph, type GraphNode, mergeEntityGraph } from "./entityGraph";
import { type Port, portKey } from "./lineageLanes";

/** The phone asks for less around a node than the desktop does. */
const UNFOLD = { limit: 80, fanout: 12 };

/**
 * The graph a page explores (orkestrator's `useEntityGraph`): the first
 * answer, and what unfolding nodes brought in since. `toggle` unfolds a node
 * (asking the server what is around it, leaving out what is drawn) or folds it
 * back; `togglePort` opens a step's role back or forth in time.
 */
export const useEntityGraph = (answer: EntityGraphFragment, include: EntityGraphEdgeKind[], lineage: EntityGraphLineage) => {
  const client = useMikroClient();
  const [state, setState] = React.useState<EntityGraphState>(() => mergeEntityGraph(null, answer));
  const latest = React.useRef(state);
  React.useEffect(() => {
    latest.current = state;
  }, [state]);
  const merged = React.useRef(answer);
  React.useEffect(() => {
    if (merged.current === answer) return;
    merged.current = answer;
    setState((current) => mergeEntityGraph(current, answer));
  }, [answer]);

  const [loading, setLoading] = React.useState<string | null>(null);

  const ask = async (from: string, variables: Omit<UnfoldEntityGraphQueryVariables, "exclude" | "include">) => {
    setLoading(from);
    try {
      const { data } = await client.query<UnfoldEntityGraphQuery, UnfoldEntityGraphQueryVariables>({
        query: UnfoldEntityGraphDocument,
        variables: { include, lineage, ...UNFOLD, ...variables, exclude: Object.keys(latest.current.nodes) },
        // Merged into the picture once; a cached copy would only be a second one.
        fetchPolicy: "no-cache",
      });
      if (data?.entityGraphUnfold) setState((current) => mergeEntityGraph(current, data.entityGraphUnfold, from));
    } catch (error) {
      toast.error(`Couldn't load what is around it: ${(error as Error).message}`);
    } finally {
      setLoading(null);
    }
  };

  /** Fold a node that was unfolded, or unfold one with more around it. */
  const toggle = (key: string) => {
    if (loading) return;
    const node = state.nodes[key];
    if (!node) return;
    if (state.unfolded.includes(key)) setState((current) => foldEntityGraph(current, key));
    else if (node.hasMore) void ask(node.key, { keys: [node.key], depth: 1 });
  };

  /**
   * Open a role of a step, back (a top port: what went in, and where it came
   * from) or forth (a bottom port: what came out or carried on). Again, it folds.
   */
  const togglePort = (step: GraphNode, port: Port) => {
    if (loading) return;
    const key = portKey(step.key, port);
    if (state.unfolded.includes(key)) {
      setState((current) => foldEntityGraph(current, key));
      return;
    }
    const back = port.side === "in";
    const at = step.start ? new Date(step.start as string) : null;
    const events = at ? (back ? { to: new Date(at.getTime() + 1).toISOString() } : { from: at.toISOString() }) : undefined;
    const way = back ? EntityGraphLineage.Up : EntityGraphLineage.Down;
    void (port.hidden.length
      ? ask(key, { keys: port.hidden.map((thing) => thing.key), depth: 1, lineage: way, events })
      : ask(key, {
          keys: [step.key],
          depth: 2,
          lineage: way,
          events,
          partners: {
            roles: port.asked ? [port.asked] : undefined,
            directions: back ? [RoleDirection.In, RoleDirection.Through] : [RoleDirection.Out, RoleDirection.Through],
          },
        }));
  };

  /** The ports opened so far: their things are drawn. */
  const openPorts = React.useMemo(() => new Set(state.unfolded.filter((key) => key.includes("|"))), [state.unfolded]);

  return { state, loading, toggle, togglePort, openPorts };
};
