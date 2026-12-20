import { EntityGraphEdgeKind, EntityGraphNodeKind } from "../api/graphql";
import type { EntityGraphState, GraphNode } from "./entityGraph";

/**
 * The two graphs of an entity, kept apart on purpose:
 *
 * - LINEAGE is TEMPORAL: on a time axis, a lane per thing (`lineageLanes.ts`,
 *   drawn by `EntityLineageFlow`): the protocol events each went through, what
 *   it was made from and what was made from it. Whatever came out of something
 *   else is here, because it happened in an event.
 * - RELATIONS is TIMELESS: how things stand to each other whenever you look,
 *   what is part of what (whole above part) and the curated relations between
 *   them ("synapses onto"), as circles a force layout spreads out, with no
 *   axis (drawn by `RelationsGraphFlow`, laid out by `relationsLayout`); the
 *   data about a thing is a count on its circle. Nothing
 *   made-from is drawn here. Four or more parts of one kind of one whole are
 *   one stacked tile until opened; the start is never folded into one.
 */
export type GraphView = "lineage" | "relations";

/** `?view=`: "parts" was the relations graph's old name. */
export const viewFromParam = (asked: string | null): GraphView | null =>
  asked === "lineage" ? "lineage" : asked === "relations" || asked === "parts" ? "relations" : null;

export type PicNode =
  | { type: "thing"; id: string; node: GraphNode; root: boolean; data: number }
  | { type: "group"; id: string; members: GraphNode[]; data: number };

export type PicEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
  /** part: whole to part; relation: a curated relation, read source to target. */
  style: "part" | "relation";
  /** A relation read differently from its two ends ("synapses onto" / "receives synapses from") points; one that reads the same both ways does not. */
  directed?: boolean;
  /** The things it carries (the part): what puts it on the start's path. */
  carries: string[];
};

export type Picture = { nodes: PicNode[]; edges: PicEdge[] };

/** From this many siblings of one kind on, they are one stacked tile. */
export const GROUP_AT = 4;

/**
 * Which tile shows each thing: its own, or its siblings' stack. Siblings are
 * things with one whole and one kind; opened stacks and the start stay apart.
 */
const groupSiblings = (
  things: GraphNode[],
  parentOf: (thing: GraphNode) => string | null,
  roots: ReadonlySet<string>,
  opened: ReadonlySet<string>,
) => {
  const sets = new Map<string, GraphNode[]>();
  for (const thing of things) {
    const parent = parentOf(thing);
    if (!parent || roots.has(thing.key)) continue;
    const id = `group:${parent}:${thing.entityKind?.id ?? "?"}`;
    sets.set(id, [...(sets.get(id) ?? []), thing]);
  }
  const shownAs = new Map<string, string>();
  const groups = new Map<string, GraphNode[]>();
  for (const [id, members] of sets) {
    if (members.length < GROUP_AT || opened.has(id)) continue;
    groups.set(id, members);
    for (const member of members) shownAs.set(member.key, id);
  }
  return { shown: (key: string) => shownAs.get(key) ?? key, groups };
};

/** Edges collected by their two ends, each remembering the things it carries. */
const edgeBook = () => {
  const book = new Map<string, Omit<PicEdge, "carries"> & { carries: GraphNode[] }>();
  return {
    add: (edge: Omit<PicEdge, "id" | "carries">, carries?: GraphNode) => {
      const id = `${edge.source}>${edge.target}`;
      const had = book.get(id);
      if (had) {
        if (carries && !had.carries.some((thing) => thing.key === carries.key)) had.carries.push(carries);
        return;
      }
      book.set(id, { ...edge, id, carries: carries ? [carries] : [] });
    },
    all: () => [...book.values()],
  };
};

export const relationsPicture = (state: EntityGraphState, opened: ReadonlySet<string> = new Set()): Picture => {
  const edges = Object.values(state.edges);
  const roots = new Set(state.roots);
  const things = Object.values(state.nodes).filter((node) => node.kind === EntityGraphNodeKind.Entity);
  const wholeOf = (thing: GraphNode) =>
    edges.find((edge) => edge.kind === EntityGraphEdgeKind.PartOf && edge.source === thing.key && state.nodes[edge.target])?.target ?? null;
  const { shown, groups } = groupSiblings(things, wholeOf, roots, opened);
  const dataOf = (keys: string[]) =>
    new Set(edges.filter((edge) => edge.kind === EntityGraphEdgeKind.Mentions && keys.includes(edge.source)).map((edge) => edge.target)).size;

  const book = edgeBook();
  for (const thing of things) {
    const whole = wholeOf(thing);
    if (whole) book.add({ source: shown(whole), target: shown(thing.key), style: "part" }, thing);
  }
  for (const edge of edges) {
    if (edge.kind !== EntityGraphEdgeKind.Relation || !state.nodes[edge.source] || !state.nodes[edge.target]) continue;
    const label = edge.sourceFeature && edge.sourceFeature !== "general" ? `${edge.label ?? "relates to"} (${edge.sourceFeature})` : (edge.label ?? "relates to");
    const directed = !!edge.inverseLabel && edge.inverseLabel !== edge.label;
    book.add({ source: shown(edge.source), target: shown(edge.target), style: "relation", label, directed });
  }
  return {
    nodes: [
      ...things
        .filter((thing) => shown(thing.key) === thing.key)
        .map((node): PicNode => ({ type: "thing", id: node.key, node, root: roots.has(node.key), data: dataOf([node.key]) })),
      ...[...groups].map(([id, members]): PicNode => ({ type: "group", id, members, data: dataOf(members.map((m) => m.key)) })),
    ],
    edges: book.all().map(({ carries, ...edge }): PicEdge => ({ ...edge, carries: carries.map((thing) => thing.key) })),
  };
};

/**
 * The start's own path through the parts: the chain of wholes above it (its
 * brain, its mouse), and the tiles those lines join. Only an entity start has
 * one: an event or a project's members are many paths.
 */
export const spineOf = (state: EntityGraphState, picture: Picture): { nodes: Set<string>; edges: Set<string> } => {
  const starts = state.roots.filter((root) => state.nodes[root]?.kind === EntityGraphNodeKind.Entity);
  if (starts.length !== 1) return { nodes: new Set(), edges: new Set() };
  const line = new Set(starts);
  for (let at: string | undefined = starts[0]; at; ) {
    const whole: string | undefined = Object.values(state.edges).find((edge) => edge.kind === EntityGraphEdgeKind.PartOf && edge.source === at)?.target;
    if (!whole || line.has(whole)) break;
    line.add(whole);
    at = whole;
  }
  const edges = picture.edges.filter((edge) => edge.style !== "relation" && edge.carries.some((key) => line.has(key)));
  return {
    nodes: new Set([...starts, ...edges.flatMap((edge) => [edge.source, edge.target])]),
    edges: new Set(edges.map((edge) => edge.id)),
  };
};

/** Each view asks the server only for the lines it draws. */
export const INCLUDE: Record<GraphView, EntityGraphEdgeKind[]> = {
  lineage: [EntityGraphEdgeKind.Participates, EntityGraphEdgeKind.MadeFrom, EntityGraphEdgeKind.Mentions],
  // Never MADE_FROM or PARTICIPATES: those are events, and events are lineage.
  relations: [EntityGraphEdgeKind.PartOf, EntityGraphEdgeKind.Relation, EntityGraphEdgeKind.Mentions],
};

/** How far out each view walks by default: the lineage starts at the start (its events, what it came from and what came of it) and grows on click. */
export const DEFAULT_DEPTH: Record<GraphView, number> = { lineage: 1, relations: 3 };
