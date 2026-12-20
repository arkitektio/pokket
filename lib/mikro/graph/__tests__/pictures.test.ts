import { describe, expect, it, jest } from "@jest/globals";

// The generated module brings its hooks, and with them the toasts' native side.
jest.mock("sonner-native", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));
import { EntityGraphEdgeKind, type EntityGraphFragment, EntityGraphNodeKind, InstanceVerb, RoleDirection } from "../../api/graphql";
import { mergeEntityGraph } from "../entityGraph";
import { relationsPicture, spineOf, viewFromParam } from "../pictures";

type N = EntityGraphFragment["nodes"][number];
type E = EntityGraphFragment["edges"][number];

const kind = (id: string, label: string) => ({ id, key: label.toLowerCase(), label, category: "SPECIMEN" }) as N["entityKind"];
const thing = (id: string, name: string, k = kind("slice", "Slice")): N =>
  ({ key: `entity:${id}`, kind: EntityGraphNodeKind.Entity, id, name, depth: 0, hasMore: false, coded: false, entityKind: k }) as N;
const event = (id: string, name: string, start: string): N =>
  ({ key: `event:${id}`, kind: EntityGraphNodeKind.Event, id, name, depth: 1, hasMore: false, coded: false, start }) as N;
const data = (id: string): N => ({ key: `dataset:${id}`, kind: EntityGraphNodeKind.Data, id, name: `data ${id}`, depth: 2, hasMore: false, coded: false }) as N;
const takes = (entity: string, ev: string, direction: RoleDirection, role = "x"): E =>
  ({ key: `p:${entity}:${ev}`, kind: EntityGraphEdgeKind.Participates, source: `entity:${entity}`, target: `event:${ev}`, role, direction }) as E;
const partOf = (part: string, whole: string): E =>
  ({ key: `w:${part}`, kind: EntityGraphEdgeKind.PartOf, source: `entity:${part}`, target: `entity:${whole}` }) as E;

/** A mouse perfused; its brain cut into six slices; four of them stained, one of those mounted and imaged. */
const demo = () => {
  const slices = ["s1", "s2", "s3", "s4", "s5", "s6"].map((id) => thing(id, id.toUpperCase()));
  const nodes: N[] = [
    thing("mouse", "Mouse", kind("mouse", "Mouse")),
    thing("brain", "Brain", kind("brain", "Brain")),
    thing("ab", "anti-GFP", kind("ab", "Antibody")),
    ...slices,
    event("perf", "Perfusion", "2026-01-01"),
    event("cut", "Vibratome", "2026-01-02"),
    event("stain", "Immunostaining", "2026-01-03"),
    event("mount", "Mounting", "2026-01-04"),
    data("d1"),
  ];
  const edges: E[] = [
    partOf("brain", "mouse"),
    ...slices.map((s) => partOf(s.id, "brain")),
    takes("mouse", "perf", RoleDirection.Through),
    takes("brain", "cut", RoleDirection.Through),
    ...slices.map((s) => takes(s.id, "cut", RoleDirection.Out)),
    ...["s1", "s2", "s3", "s4"].map((s) => takes(s, "stain", RoleDirection.Through)),
    takes("ab", "stain", RoleDirection.In),
    takes("s4", "mount", RoleDirection.Through),
    { key: "m", kind: EntityGraphEdgeKind.Mentions, source: "entity:s4", target: "dataset:d1", verb: InstanceVerb.Measures, event: "mount" } as E,
  ];
  return mergeEntityGraph(null, { roots: ["entity:s4"], nodes, edges, truncated: false });
};

const pairs = (picture: ReturnType<typeof relationsPicture>) => picture.edges.map((edge) => `${edge.source} > ${edge.target}${edge.label ? ` (${edge.label})` : ""}`).sort();

describe("relations picture", () => {
  it("is a tree of wholes and parts, with the data about each counted on it", () => {
    const picture = relationsPicture(demo());
    expect(pairs(picture)).toEqual(["entity:brain > entity:s4", "entity:brain > group:entity:brain:slice", "entity:mouse > entity:brain"].sort());
    const s4 = picture.nodes.find((node) => node.id === "entity:s4");
    expect(s4?.type === "thing" && s4.data).toBe(1);
  });

  it("draws relations as lines, pointing only when they read differently from each end, and never what happened", () => {
    const base = demo();
    const state = mergeEntityGraph(base, {
      roots: base.roots,
      nodes: [thing("n7", "Neuron 7", kind("cell", "Cell")), thing("lm", "Littermate", kind("mouse", "Mouse"))],
      edges: [
        { key: "r1", kind: EntityGraphEdgeKind.Relation, source: "entity:s4", target: "entity:n7", label: "Synapses onto", inverseLabel: "Receives synapses from" } as E,
        { key: "r2", kind: EntityGraphEdgeKind.Relation, source: "entity:mouse", target: "entity:lm", label: "Littermate of", inverseLabel: null } as E,
        { key: "mf", kind: EntityGraphEdgeKind.MadeFrom, source: "entity:s4", target: "entity:brain", event: "cut" } as E,
      ],
      truncated: false,
    });
    const relations = relationsPicture(state).edges.filter((edge) => edge.style === "relation");
    expect(relations.map((edge) => [edge.label, edge.directed])).toEqual([
      ["Synapses onto", true],
      ["Littermate of", false],
    ]);
    expect(pairs(relationsPicture(state))).not.toContain("entity:s4 > entity:brain");
  });
});

describe("the view asked for", () => {
  it("reads the old parts name as the relations graph", () => {
    expect(viewFromParam("parts")).toBe("relations");
    expect(viewFromParam("relations")).toBe("relations");
    expect(viewFromParam("lineage")).toBe("lineage");
    expect(viewFromParam("nope")).toBeNull();
  });
});

describe("the start's spine", () => {
  it("is the chain of wholes in the parts", () => {
    const state = demo();
    expect([...spineOf(state, relationsPicture(state)).nodes].sort()).toEqual(["entity:brain", "entity:mouse", "entity:s4"]);
  });
});
