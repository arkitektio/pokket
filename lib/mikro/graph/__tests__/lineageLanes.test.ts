import { describe, expect, it, jest } from "@jest/globals";
import { EntityGraphEdgeKind, type EntityGraphFragment, EntityGraphNodeKind, EventCategory, InstanceVerb, RoleDirection } from "../../api/graphql";
import { mergeEntityGraph } from "../entityGraph";
import { gapText, lineageLanes } from "../lineageLanes";

// The generated module brings its hooks, and with them the toasts' native side.
jest.mock("sonner-native", () => ({ toast: { error: jest.fn(), success: jest.fn() } }));

type N = EntityGraphFragment["nodes"][number];
type E = EntityGraphFragment["edges"][number];

const kind = (id: string, label: string) => ({ id, key: label.toLowerCase(), label, category: "SPECIMEN" }) as N["entityKind"];
const thing = (id: string, name: string, k = kind("slice", "Slice")): N =>
  ({ key: `entity:${id}`, kind: EntityGraphNodeKind.Entity, id, name, depth: 0, hasMore: false, coded: false, entityKind: k, more: [] }) as N;
const event = (id: string, name: string, start: string, category = EventCategory.Procedure): N =>
  ({ key: `event:${id}`, kind: EntityGraphNodeKind.Event, id, name, depth: 1, hasMore: false, coded: false, start, category, more: [] }) as N;
const data = (id: string): N => ({ key: `dataset:${id}`, kind: EntityGraphNodeKind.Data, id, name: `data ${id}`, depth: 2, hasMore: false, coded: false, more: [] }) as N;
const takes = (entity: string, ev: string, direction: RoleDirection, role: string): E =>
  ({ key: `p:${entity}:${ev}`, kind: EntityGraphEdgeKind.Participates, source: `entity:${entity}`, target: `event:${ev}`, role, direction }) as E;
const made = (thing: string, from: string, ev: string): E =>
  ({ key: `m:${thing}:${from}`, kind: EntityGraphEdgeKind.MadeFrom, source: `entity:${thing}`, target: `entity:${from}`, event: ev }) as E;

/**
 * A mouse perfused into a brain; the brain cut into six slices; four stained
 * in one go with an antibody (used elsewhere too), S4 stained again a week
 * later and imaged.
 */
const demo = (root = "entity:s4") => {
  const slices = ["s1", "s2", "s3", "s4", "s5", "s6"].map((id) => thing(id, id.toUpperCase()));
  const nodes: N[] = [
    thing("mouse", "Mouse", kind("mouse", "Mouse")),
    thing("brain", "Brain", kind("brain", "Brain")),
    thing("ab", "anti-GFP", kind("ab", "Antibody")),
    thing("other", "Other slice"),
    ...slices,
    event("perf", "Perfusion", "2026-01-01T10:00:00Z"),
    event("cut", "Vibratome", "2026-01-02T10:00:00Z"),
    event("stain", "Immunostaining", "2026-01-03T10:00:00Z"),
    event("stain2", "Immunostaining", "2026-01-10T10:00:00Z"),
    event("elsewhere", "Immunostaining", "2026-01-05T10:00:00Z"),
    event("img", "Confocal", "2026-01-11T10:00:00Z", EventCategory.Measurement),
    data("d1"),
  ];
  const edges: E[] = [
    takes("mouse", "perf", RoleDirection.Through, "subject"),
    takes("brain", "perf", RoleDirection.Out, "brain"),
    made("brain", "mouse", "perf"),
    takes("brain", "cut", RoleDirection.In, "source"),
    ...slices.flatMap((s) => [takes(s.id, "cut", RoleDirection.Out, "slice"), made(s.id, "brain", "cut")]),
    ...["s1", "s2", "s3", "s4"].map((s) => takes(s, "stain", RoleDirection.Through, "slice")),
    takes("ab", "stain", RoleDirection.In, "antibody"),
    // A slice that went through the staining "made from" its antibody only took it in: not a birth.
    made("s4", "ab", "stain"),
    takes("s4", "stain2", RoleDirection.Through, "slice"),
    // The antibody's other use: not S4's lineage.
    takes("ab", "elsewhere", RoleDirection.In, "antibody"),
    takes("other", "elsewhere", RoleDirection.Through, "slice"),
    { key: "d", kind: EntityGraphEdgeKind.Mentions, source: "entity:s4", target: "dataset:d1", verb: InstanceVerb.Measures, event: "img" } as E,
  ];
  return mergeEntityGraph(null, { roots: [root], nodes, edges, truncated: false });
};

const lines = (lanes: ReturnType<typeof lineageLanes>, kind?: "life" | "made") =>
  lanes.links.filter((l) => !kind || l.kind === kind).map((l) => `${l.source}${l.sourceHandle ? `[${l.sourceHandle}]` : ""} > ${l.target}${l.targetHandle ? `[${l.targetHandle}]` : ""}`);

describe("lineage lanes", () => {
  const lanes = lineageLanes(demo());
  const laneOf = (id: string) => lanes.lanes.find((l) => l.id === id)!;
  const stepOf = (ev: string) => lanes.steps.find((s) => s.id === `event:${ev}`)!;

  it("puts what an event made right under it, carrying straight on where what went in was used up", () => {
    expect(lanes.lanes.map((l) => `${l.id} ${l.column}`)).toEqual(["entity:mouse 0", "entity:brain 0", "entity:s4 0", "stack:event:cut:slice 1"]);
    expect(laneOf("stack:event:cut:slice").things.map((t) => t.name)).toEqual(["S1", "S2", "S3", "S5", "S6"]);
    expect(laneOf("entity:mouse").born).toBe(-0.5);
    expect(laneOf("entity:brain").born).toBe(stepOf("perf").row + 0.5);
    expect(laneOf("entity:s4").born).toBe(stepOf("cut").row + 0.5);
  });

  it("gives each event one step, with a port for each role a line runs through: in at the top, on and out at the bottom", () => {
    const ports = (ev: string) => [...stepOf(ev).ins, ...stepOf(ev).outs].map((p) => `${p.id} ${p.things.length}`);
    // The mouse carries on after its perfusion, but to nothing drawn: no port for it at the bottom.
    expect(ports("perf")).toEqual(["in:subject 1", "out:brain 1"]);
    expect(ports("cut")).toEqual(["in:source 1", "out:slice 6"]);
    expect(ports("stain")).toEqual(["in:slice 4", "out:slice 4"]);
    expect(ports("img")).toEqual(["in:measured 1"]);
    // The antibody is listed on the step, with no line and no port.
    expect(stepOf("stain").used.map((u) => u.name)).toEqual(["anti-GFP"]);
  });

  it("draws every line downwards: into a role's port, on out of it, into what was made", () => {
    expect(lines(lanes, "life")).toEqual([
      "entity:mouse[b] > event:perf[in:subject]",
      "entity:brain[b] > event:cut[in:source]",
      "entity:s4[b] > event:stain[in:slice]",
      "event:stain[out:slice] > event:stain2[in:slice]",
      "event:stain2[out:slice] > event:img[in:measured]",
      "stack:event:cut:slice[b] > event:stain[in:slice]",
    ]);
    expect(lines(lanes, "made")).toEqual([
      "event:perf[out:brain] > entity:brain[t]",
      "event:cut[out:slice] > entity:s4[t]",
      "event:cut[out:slice] > stack:event:cut:slice[t]",
    ]);
    const rowOfNode = (id: string) => laneOf(id)?.born ?? lanes.steps.find((s) => s.id === id)!.row;
    for (const link of lanes.links) expect(rowOfNode(link.target)).toBeGreaterThan(rowOfNode(link.source));
  });

  it("leaves reagents and their other uses out of the lanes", () => {
    expect(lanes.lanes.some((l) => l.id === "entity:ab" || l.id === "entity:other")).toBe(false);
    expect(lanes.steps.some((s) => s.id === "event:elsewhere")).toBe(false);
  });

  it("names each step's shape as the protocol templates do", () => {
    expect(lanes.steps.map((s) => `${s.event.name} ${s.shape}`)).toEqual([
      "Perfusion transform",
      "Vibratome transform",
      "Immunostaining alter",
      "Immunostaining alter",
      "Confocal measure",
    ]);
  });

  it("puts every moment in its own row and colours by the kind of event", () => {
    expect(lanes.rows.map((r) => r.label)).toEqual(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-10", "2026-01-11"]);
    expect(lanes.rows[3]!.gap).toBe("+7 days");
    expect(lanes.types.map((t) => `${t.label} ${t.events}`)).toEqual(["Perfusion 1", "Vibratome 1", "Immunostaining 2", "Confocal 1"]);
    expect(stepOf("img").data.map((d) => d.key)).toEqual(["dataset:d1"]);
  });

  it("shows an event that only made things as a step over what it made", () => {
    const pups = ["p1", "p2"].map((id) => thing(id, id.toUpperCase(), kind("pup", "Pup")));
    const state = mergeEntityGraph(null, {
      roots: ["event:birth"],
      nodes: [event("birth", "Birth", "2026-02-01T10:00:00Z", EventCategory.Occurrence), ...pups],
      edges: pups.map((p) => takes(p.id, "birth", RoleDirection.Out, "pup")),
      truncated: false,
    });
    const born = lineageLanes(state);
    expect(born.steps.map((s) => `${s.shape} ${s.outs.map((p) => p.id)}`)).toEqual(["create out:pup"]);
    expect(lines(born, "made")).toEqual(["event:birth[out:pup] > entity:p1[t]", "event:birth[out:pup] > entity:p2[t]"]);
    expect(born.lanes.map((l) => `${l.id} ${l.column}`)).toEqual(["entity:p1 0", "entity:p2 1"]);
  });

  it("ends on steps: a thing with more around it and nowhere drawn to go waits on its port, until that is opened", () => {
    // One step out from S4: what the brain came from, and what the other slices went on to, are not known yet.
    const full = demo();
    const nodes = Object.fromEntries(
      Object.entries(full.nodes)
        .filter(([key]) => !["entity:mouse", "event:perf"].includes(key))
        .map(([key, node]) => [key, ["entity:brain", "entity:s5", "entity:s6"].includes(key) ? { ...node, hasMore: true } : node]),
    );
    const near = { ...full, nodes };
    const cut = (lanes: ReturnType<typeof lineageLanes>) => lanes.steps.find((step) => step.id === "event:cut")!;
    const waiting = lineageLanes(near);
    expect(waiting.lanes.some((l) => l.id === "entity:brain")).toBe(false);
    expect(cut(waiting).ins.map((p) => `${p.id} waits: ${p.hidden.map((t) => t.name)}`)).toEqual(["in:source waits: Brain"]);
    // S5 and S6 went nowhere drawn; S1–S3 went on to the staining and are drawn.
    expect(cut(waiting).outs.map((p) => `${p.id} waits: ${p.hidden.map((t) => t.name)}`)).toEqual(["out:slice waits: S5,S6"]);
    expect(cut(waiting).ins[0]!.asked).toBe("source");

    const opened = lineageLanes(near, new Set(), new Set(["event:cut|in:source"]));
    expect(opened.lanes.some((l) => l.id === "entity:brain")).toBe(true);
    expect(cut(opened).ins[0]!.hidden).toEqual([]);
  });

  it("follows the start up to where it came from and down to what came of it, not its siblings", () => {
    expect([...lanes.spine].sort()).toEqual(["entity:brain", "entity:mouse", "entity:s4"]);
    const fromMouse = lineageLanes(demo("entity:mouse"));
    expect([...fromMouse.spine].sort()).toEqual(["entity:brain", "entity:mouse", "stack:event:cut:slice"]);
  });

  it("says gaps in words: days, months, years", () => {
    expect(gapText(60_000)).toBeUndefined();
    expect(gapText(3 * 86_400_000)).toBe("+3 days");
    expect(gapText(90 * 86_400_000)).toBe("+3 months");
    expect(gapText(730 * 86_400_000)).toBe("+2 years");
  });
});
