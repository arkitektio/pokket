import {
  EntityGraphEdgeKind,
  type EntityGraphEdgeFragment,
  type EntityGraphFragment,
  EntityGraphNodeKind,
  type EntityGraphNodeFragment,
  EntityGraphRootKind,
} from "../api/graphql";

/** A node as the canvas keeps it: what the server said, and whose unfolding brought it in (null: the first answer). */
export type GraphNode = EntityGraphNodeFragment & { from: string | null };
export type GraphEdge = EntityGraphEdgeFragment;

/**
 * The graph on screen: everything every answer so far brought in, merged by
 * key. `unfolded` are the nodes someone opened (their neighbours asked for).
 */
export type EntityGraphState = {
  roots: string[];
  nodes: Record<string, GraphNode>;
  edges: Record<string, GraphEdge>;
  unfolded: string[];
  truncated: boolean;
};

/**
 * Fold an answer in. New nodes remember `from`, the node whose unfolding
 * brought them; a node already there keeps its own. "More around it" only ever
 * goes away: once a node has been walked past, a later answer that stops at it
 * does not make it look unfinished again.
 */
export const mergeEntityGraph = (state: EntityGraphState | null, answer: EntityGraphFragment, from: string | null = null): EntityGraphState => {
  const nodes = { ...(state?.nodes ?? {}) };
  for (const node of answer.nodes) {
    const had = nodes[node.key];
    // The node that was unfolded is complete now, whatever the answer says of its rim.
    const done = from !== null && node.key === from;
    nodes[node.key] = had
      ? { ...had, ...node, from: had.from, hasMore: done ? false : had.hasMore && node.hasMore }
      : { ...node, from, hasMore: done ? false : node.hasMore };
  }
  const edges = { ...(state?.edges ?? {}) };
  for (const edge of answer.edges) edges[edge.key] = edge;
  return {
    roots: state?.roots ?? answer.roots,
    nodes,
    edges,
    unfolded: from !== null && !(state?.unfolded ?? []).includes(from) ? [...(state?.unfolded ?? []), from] : (state?.unfolded ?? []),
    truncated: (state?.truncated ?? false) || answer.truncated,
  };
};

/**
 * Fold a node back: what its unfolding brought in goes (and what theirs
 * brought, in turn), with every edge to it. A root, or what the first answer
 * held, never goes.
 */
export const foldEntityGraph = (state: EntityGraphState, key: string): EntityGraphState => {
  const gone = new Set<string>();
  const queue = [key];
  while (queue.length) {
    const bringer = queue.pop()!;
    for (const node of Object.values(state.nodes)) {
      if (node.from === bringer && !gone.has(node.key) && !state.roots.includes(node.key)) {
        gone.add(node.key);
        queue.push(node.key);
      }
    }
  }
  const nodes = Object.fromEntries(Object.entries(state.nodes).filter(([k]) => !gone.has(k)));
  const edges = Object.fromEntries(Object.entries(state.edges).filter(([, edge]) => !gone.has(edge.source) && !gone.has(edge.target)));
  // Whatever was folded away may have been walked past: it is unfinished again if it comes back.
  const node = nodes[key];
  if (node) nodes[key] = { ...node, hasMore: true };
  return { ...state, nodes, edges, unfolded: state.unfolded.filter((k) => k !== key && !gone.has(k)) };
};

const SEGMENT: Record<EntityGraphRootKind, string> = {
  [EntityGraphRootKind.Entity]: "entity",
  [EntityGraphRootKind.Event]: "event",
  [EntityGraphRootKind.Project]: "project",
};

export const rootKindFromSegment = (segment?: string): EntityGraphRootKind | undefined =>
  (Object.entries(SEGMENT) as [EntityGraphRootKind, string][]).find(([, s]) => s === segment)?.[0];

/** The graph page around an entity, an event or a project's members; `view` names which graph (else the page's default for it). */
export const entityGraphLink = (kind: EntityGraphRootKind, id: string, view?: "lineage" | "relations") =>
  `/mikro/entitygraph/${SEGMENT[kind]}/${encodeURIComponent(id)}${view ? `?view=${view}` : ""}`;

/** A node the graph can be re-rooted at: an entity or an event. */
export const rootKindOf = (node: Pick<GraphNode, "kind">): EntityGraphRootKind | undefined =>
  node.kind === EntityGraphNodeKind.Entity ? EntityGraphRootKind.Entity : node.kind === EntityGraphNodeKind.Event ? EntityGraphRootKind.Event : undefined;

const MORE_WORD: Record<EntityGraphEdgeKind, [string, string]> = {
  [EntityGraphEdgeKind.Participates]: ["event or participant", "events or participants"],
  [EntityGraphEdgeKind.MadeFrom]: ["thing made from or into it", "things made from or into it"],
  [EntityGraphEdgeKind.PartOf]: ["part or whole", "parts or wholes"],
  [EntityGraphEdgeKind.Relation]: ["relation", "relations"],
  [EntityGraphEdgeKind.Mentions]: ["data", "data"],
  [EntityGraphEdgeKind.Continues]: ["event in its life", "events in its life"],
};

/** "12 events or participants, 3 parts or wholes": what is around a node that is not drawn. */
export const moreText = (node: Pick<GraphNode, "more">): string | null =>
  node.more.length
    ? node.more
        .filter((m) => m.count > 0)
        .map((m) => `${m.count} ${MORE_WORD[m.kind][m.count === 1 ? 0 : 1]}`)
        .join(", ") || null
    : null;
