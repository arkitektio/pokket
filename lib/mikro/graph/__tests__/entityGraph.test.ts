import { describe, expect, it, jest } from "@jest/globals";

// The generated module brings its hooks, and with them the toasts' native side.
jest.mock("sonner-native", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
import { EntityGraphEdgeKind, type EntityGraphFragment, EntityGraphNodeKind, EntityGraphRootKind } from "../../api/graphql";
import { entityGraphLink, foldEntityGraph, mergeEntityGraph, rootKindFromSegment } from "../entityGraph";

const node = (key: string, hasMore = false) =>
  ({ key, kind: EntityGraphNodeKind.Entity, id: key.split(":")[1], name: key, depth: 0, hasMore, coded: false }) as EntityGraphFragment["nodes"][number];
const edge = (source: string, target: string, kind = EntityGraphEdgeKind.PartOf) =>
  ({ key: `${source}-${target}`, kind, source, target }) as EntityGraphFragment["edges"][number];
const answer = (roots: string[], nodes: EntityGraphFragment["nodes"], edges: EntityGraphFragment["edges"], truncated = false): EntityGraphFragment => ({
  roots,
  nodes,
  edges,
  truncated,
});

describe("entity graph", () => {
  const first = mergeEntityGraph(null, answer(["entity:1"], [node("entity:1"), node("entity:2", true)], [edge("entity:2", "entity:1")]));

  it("unfolds a node: its neighbours join, it is no longer unfinished, and folding takes them away again", () => {
    const opened = mergeEntityGraph(first, answer(["entity:2"], [node("entity:2", true), node("entity:3", true)], [edge("entity:3", "entity:2")]), "entity:2");
    expect(Object.keys(opened.nodes)).toEqual(["entity:1", "entity:2", "entity:3"]);
    expect(opened.nodes["entity:2"].hasMore).toBe(false);
    expect(opened.nodes["entity:3"].from).toBe("entity:2");
    expect(opened.unfolded).toEqual(["entity:2"]);

    const folded = foldEntityGraph(opened, "entity:2");
    expect(Object.keys(folded.nodes)).toEqual(["entity:1", "entity:2"]);
    expect(Object.keys(folded.edges)).toEqual(["entity:2-entity:1"]);
    expect(folded.nodes["entity:2"].hasMore).toBe(true);
    expect(folded.unfolded).toEqual([]);
  });

  it("folds what an unfolded neighbour brought in too, and never a root", () => {
    const a = mergeEntityGraph(first, answer(["entity:2"], [node("entity:3"), node("entity:1")], [edge("entity:3", "entity:2")]), "entity:2");
    const b = mergeEntityGraph(a, answer(["entity:3"], [node("entity:4")], [edge("entity:4", "entity:3")]), "entity:3");
    expect(Object.keys(foldEntityGraph(b, "entity:2").nodes)).toEqual(["entity:1", "entity:2"]);
  });

  it("links a root by its segment and reads it back", () => {
    expect(entityGraphLink(EntityGraphRootKind.Project, "7")).toBe("/mikro/entitygraph/project/7");
    expect(rootKindFromSegment("event")).toBe(EntityGraphRootKind.Event);
    expect(rootKindFromSegment("nope")).toBeUndefined();
  });
});
