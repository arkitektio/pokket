import type { ApolloClient, Reference } from "@apollo/client";
import * as React from "react";
import type { ListSnapshot } from "./session/frames";
import { useRekuestSession } from "./session/hooks";
import { useRekuestClient } from "./useTaskStream";

/**
 * The organization's agents, live (`agents:org` on the caller session,
 * orkestrator's `AgentUpdater`): whether each is connected, blocked, and when
 * it was last seen, written onto the agent in the cache, so every list and
 * page showing it greys it out or brings it back in place.
 */

/** An agent as the feed sends it. */
export type WireAgentChange = {
  id: string;
  name: string;
  connected: boolean;
  blocked: boolean;
  last_seen?: string | null;
};

type AgentEvent = { create?: WireAgentChange | null; update?: WireAgentChange | null; delete?: string | null };

/** The lists the server filters: a new agent is not written in, they are asked again. */
export const AGENT_LIST_QUERIES = ["Agents", "AgentCounts"];

/** Writes what changed onto the cached agent; whether it came or went (`connected` flipped). */
export const applyAgentChange = (client: ApolloClient<any>, change: WireAgentChange): boolean => {
  let flipped = false;
  client.cache.modify({
    id: client.cache.identify({ __typename: "Agent", id: change.id }),
    fields: {
      name: () => change.name,
      connected: (previous: boolean) => {
        flipped = previous !== change.connected;
        return change.connected;
      },
      blocked: () => change.blocked,
      lastSeen: () => change.last_seen ?? null,
    },
  });
  return flipped;
};

/** A deleted agent leaves every list. */
const removeAgent = (client: ApolloClient<any>, id: string) =>
  client.cache.modify({
    fields: {
      agents(existing, { readField }) {
        return Array.isArray(existing) ? existing.filter((ref: Reference) => readField("id", ref) !== id) : existing;
      },
    },
  });

const REFETCH_DEBOUNCE_MS = 750;

/** Follows `agents:org` while mounted; the session watches it once however many screens do. */
export const useAgentStream = () => {
  const client = useRekuestClient();
  const session = useRekuestSession();
  React.useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const pending = new Set<string>();
    const refetch = (names: readonly string[]) => {
      names.forEach((name) => pending.add(name));
      if (timeout) return;
      timeout = setTimeout(() => {
        timeout = undefined;
        const include = [...pending];
        pending.clear();
        void client.refetchQueries({ include }).catch(() => undefined);
      }, REFETCH_DEBOUNCE_MS);
    };
    const stop = session.watch("agents:org", {
      onData: (item) => {
        const event = item as AgentEvent;
        const flipped = event.update ? applyAgentChange(client, event.update) : false;
        if (event.delete) removeAgent(client, event.delete);
        // An update is written in place: the counts are asked again only when one came or went.
        // A new or deleted agent changes the lists too.
        if (event.create || event.delete) refetch(AGENT_LIST_QUERIES);
        else if (flipped) refetch(["AgentCounts"]);
      },
      onResync: (snapshot, reason) => {
        if (reason === "new") return;
        for (const row of (snapshot as ListSnapshot<WireAgentChange>).rows ?? []) applyAgentChange(client, row);
        refetch(AGENT_LIST_QUERIES);
      },
    });
    return () => {
      stop();
      if (timeout) clearTimeout(timeout);
    };
  }, [client, session]);
};
