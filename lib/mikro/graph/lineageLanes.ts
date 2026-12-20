import { EntityGraphEdgeKind, EntityGraphNodeKind, EventCategory, RoleDirection } from "../api/graphql";
import { spanLabel } from "./spanLabel";
import type { EntityGraphState, GraphNode } from "./entityGraph";

/**
 * The lineage of things on a time axis, read top to bottom: every line goes
 * downwards.
 *
 * - Every thing is a LANE, a column. Its head is where it begins: half a row
 *   under the event that made it, or half a row above its first event.
 * - Time runs downwards in ROWS, one per moment an event happened. Two events
 *   at different times are never in one row.
 * - An event is a STEP, one node in its row, with a PORT for each role it
 *   filled, as the protocol names them: what went in arrives at a port on its
 *   top, what carries on (THROUGH) or came out (OUT) leaves from a port on its
 *   bottom. A thing that went through is one line in and on out of the same
 *   role; what went in and was used up ends at its port; what came out hangs
 *   under the step, in a lane of its own. Reagents (in, nothing made from them)
 *   are listed on their port with no line: they meet a sample only at a step.
 *   Steps are coloured by the kind of event (the same procedure, the same
 *   colour).
 *
 * A used-up input's column is taken over by the first thing made from it, so
 * a lineage reads straight down. Four or more things of one kind made by one
 * event share a lane until it is opened; the start never does.
 */

export type Lane = {
  id: string;
  /** One thing, or the siblings of a stack. */
  things: GraphNode[];
  root: boolean;
  column: number;
  /** Where its head is, in rows: half a row under the event that made it, or half a row above its first event. */
  born: number;
  /** Its last row: where its line ends. */
  ends: number;
  /** Data about it no event acquired. */
  data: GraphNode[];
};

export type Row = { index: number; at: string | null; label: string; gap?: string };

export type Port = {
  /** "in:slice", "out:slice": its handle on the step. */
  id: string;
  side: "in" | "out";
  role: string;
  /** The role's key as the protocol has it, to ask the server for more in it; null where no role was said. */
  asked: string | null;
  /** What filled it (a stack's members each). */
  things: GraphNode[];
  /**
   * What filled it but is not drawn: it would end the picture on a thing with
   * more around it. The picture ends on steps; these wait on the port, which
   * unfolds them (back from a top port, forth from a bottom one).
   */
  hidden: GraphNode[];
  /** Only reagents in it: nothing is drawn into it, they are listed on it. */
  used: boolean;
};

/** A port's key across the picture: its step and its handle, `event:7|in:brain`. */
export const portKey = (step: string, port: Pick<Port, "id">) => `${step}|${port.id}`;

/**
 * What a step did, as the protocol templates name it (their symbols): ALTER
 * (things went through), TRANSFORM (one thing became others), COMBINE (several
 * became one), CREATE (from nothing recorded), END (used up, nothing after);
 * MEASURE for a measurement.
 */
export type StepShape = "alter" | "transform" | "combine" | "create" | "end" | "measure";

export type Step = {
  /** The event's node key. */
  id: string;
  event: GraphNode;
  shape: StepShape;
  row: number;
  /** Its colour, by the kind of event. */
  type: string;
  /** Its roles that lines run into (top) and out of (bottom): a role nothing is drawn through is left off. */
  ins: Port[];
  outs: Port[];
  /** What went in that nothing was made from: reagents, listed, never drawn. */
  used: GraphNode[];
  /** Data it acquired. */
  data: GraphNode[];
  /** The lanes it draws lines to: it sits over the middle of them. */
  lanes: string[];
};

export type Link = {
  id: string;
  source: string;
  sourceHandle?: string;
  target: string;
  targetHandle?: string;
  /** life: a lane's line, head to step, step to step; made: a step down into what it made. */
  kind: "life" | "made";
  lane: string;
  label?: string;
};

export type EventType = { key: string; label: string; events: number };

export type Lanes = {
  lanes: Lane[];
  rows: Row[];
  steps: Step[];
  links: Link[];
  /** The kinds of event, in the order they first happen: a step's colour is its index. */
  types: EventType[];
  /** The start's own lanes: it, what it was made from and what was made from it, all the way. Empty but for one entity start. */
  spine: Set<string>;
};

/** From this many things of one kind made by one event on, they share a lane. */
export const STACK_AT = 4;

const typeOf = (event: GraphNode) => `${event.category ?? ""}:${(event.name ?? "").trim().toLowerCase()}`;
const DAY = 24 * 60 * 60 * 1000;
const day = (at: string) => new Date(at).toLocaleDateString("sv-SE");
const clock = (at: string) => new Date(at).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" });

/** "+3 days", "+5 months", "+2 years": how long after the row above; nothing within a day. */
export const gapText = (ms: number): string | undefined => {
  const days = Math.round(ms / DAY);
  return ms / DAY < 1.5 ? undefined : `+${spanLabel(days)}`;
};

/** A lane's name: its thing's, or "5 × Slice" for a stack. */
export const laneName = (lane: Pick<Lane, "things">) =>
  lane.things.length === 1 ? lane.things[0]!.name || "Unnamed" : `${lane.things.length} × ${lane.things[0]?.entityKind?.label ?? "thing"}`;

const pushTo = <K, V>(map: Map<K, V[]>, key: K, value: V) => map.set(key, [...(map.get(key) ?? []), value]);

/**
 * `opened`: stacks drawn one by one. `openPorts`: ports (`portKey`) unfolded,
 * whose things are drawn even where nothing more of them is known.
 */
export const lineageLanes = (state: EntityGraphState, opened: ReadonlySet<string> = new Set(), openPorts: ReadonlySet<string> = new Set()): Lanes => {
  const at = (key: string | null | undefined) => (key ? state.nodes[key] : undefined);
  const edges = Object.values(state.edges).filter((edge) => at(edge.source) && at(edge.target));
  const roots = new Set(state.roots);
  const eventKey = (id: string | null | undefined) => (id ? `event:${id}` : null);

  const participations = edges.filter((edge) => edge.kind === EntityGraphEdgeKind.Participates);
  // Which way each thing took part in each event.
  const directionAt = new Map(participations.map((edge) => [`${edge.source}@${edge.target}`, edge.direction]));
  // Births only: what an event brought out, made from what went in. Something that went THROUGH an
  // event and is said to be "made from" what went in (a slice and its antibody) only took that in: it
  // meets it at the event, it is not born there.
  const madeFrom = edges.filter((edge) => {
    if (edge.kind !== EntityGraphEdgeKind.MadeFrom || edge.source === edge.target) return false;
    const event = eventKey(edge.event);
    return !event || directionAt.get(`${edge.source}@${event}`) !== RoleDirection.Through;
  });
  const mentions = edges.filter((edge) => edge.kind === EntityGraphEdgeKind.Mentions);
  // What went in at an event and had something made from it: an ancestor, not a reagent.
  const consumed = new Set(madeFrom.flatMap((edge) => (edge.event ? [`${edge.target}@${eventKey(edge.event)}`] : [])));
  const carriesOn = (edge: (typeof participations)[number]) =>
    edge.direction === RoleDirection.Through || edge.direction === RoleDirection.Out || consumed.has(`${edge.source}@${edge.target}`);

  // Only what is linked to the start by what was done to it, made from or into it: a reagent's other uses are not its lineage.
  const near = new Map<string, string[]>();
  const join = (a: string, b: string) => {
    pushTo(near, a, b);
    pushTo(near, b, a);
  };
  for (const edge of participations) if (carriesOn(edge)) join(edge.source, edge.target);
  for (const edge of madeFrom) {
    // Through the event that made it; straight across only when that event is not known.
    const event = eventKey(edge.event);
    if (at(event)) {
      join(edge.source, event!);
      join(edge.target, event!);
    } else join(edge.source, edge.target);
  }
  for (const edge of mentions) {
    join(edge.source, edge.target);
    const event = eventKey(edge.event);
    if (at(event)) join(edge.target, event!);
  }
  const reached = new Set(state.roots.filter((key) => at(key)));
  const queue = [...reached];
  while (queue.length) {
    for (const next of near.get(queue.pop()!) ?? []) {
      if (reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }
  const things = [...reached].map((key) => state.nodes[key]!).filter((node) => node.kind === EntityGraphNodeKind.Entity);

  // The event that made each thing (the earliest), and what it was made from.
  const time = (key: string | null) => (key ? ((at(key)?.start as string | null | undefined) ?? null) : null);
  const byTime = (a: string | null, b: string | null) => (time(a) ?? "￿").localeCompare(time(b) ?? "￿");
  const makerOf = new Map<string, string>();
  for (const thing of things) {
    const makers = [
      ...madeFrom.filter((edge) => edge.source === thing.key).map((edge) => eventKey(edge.event)),
      ...participations.filter((edge) => edge.source === thing.key && edge.direction === RoleDirection.Out).map((edge) => edge.target),
    ].filter((key): key is string => !!key && reached.has(key));
    const maker = makers.sort(byTime)[0];
    if (maker) makerOf.set(thing.key, maker);
  }

  /*
   * Which things are drawn. The picture ends on steps: a thing is drawn between
   * the step it came out of and a step it went into. Where one of those is not
   * known yet and the server has more around it, it waits on its port instead
   * (the brain on the cut's "source", the other slices on its "slice"). The
   * start, things of an opened port, and things with nothing more around them
   * are always drawn.
   */
  const roleOf = (role: string | null | undefined, fallback: string) => role?.trim() || fallback;
  const goesInto = new Set<string>();
  const inPorts = new Map<string, string[]>();
  for (const edge of participations) {
    if (!reached.has(edge.target)) continue;
    const role = roleOf(edge.role, edge.direction === RoleDirection.Out ? "made" : "in");
    if (edge.direction === RoleDirection.Out) pushTo(inPorts, edge.source, `${edge.target}|out:${role}`);
    else if (carriesOn(edge)) {
      goesInto.add(edge.source);
      pushTo(inPorts, edge.source, `${edge.target}|in:${role}`);
    }
  }
  for (const edge of madeFrom) {
    const step = eventKey(edge.event);
    if (!step || !reached.has(step)) continue;
    goesInto.add(edge.target);
    pushTo(inPorts, edge.target, `${step}|in:${roleOf(edge.sourceRole, "from")}`);
    pushTo(inPorts, edge.source, `${step}|out:${roleOf(edge.role, "made")}`);
  }
  for (const edge of mentions) {
    const step = eventKey(edge.event);
    if (step && reached.has(step)) goesInto.add(edge.source);
  }
  const drawn = (thing: GraphNode) =>
    roots.has(thing.key) ||
    (inPorts.get(thing.key) ?? []).some((key) => openPorts.has(key)) ||
    ((makerOf.has(thing.key) || !thing.hasMore) && (goesInto.has(thing.key) || !thing.hasMore));
  const shownThings = things.filter(drawn);

  // Stacks: things of one kind one event made, unless opened; the start stands apart.
  const sets = new Map<string, GraphNode[]>();
  for (const thing of shownThings) {
    const maker = makerOf.get(thing.key);
    if (maker && !roots.has(thing.key)) pushTo(sets, `stack:${maker}:${thing.entityKind?.id ?? "?"}`, thing);
  }
  const laneOf = new Map<string, string>();
  const laneThings = new Map<string, GraphNode[]>();
  for (const [id, members] of sets) {
    if (members.length < STACK_AT || opened.has(id)) continue;
    laneThings.set(id, members);
    for (const member of members) laneOf.set(member.key, id);
  }
  for (const thing of shownThings) {
    if (laneOf.has(thing.key)) continue;
    laneOf.set(thing.key, thing.key);
    laneThings.set(thing.key, [thing]);
  }
  const lane = (key: string) => laneOf.get(key);

  // Visits: each lane at each step it went into, by which role, and whether it carried on out.
  type Visit = { step: string; in: string; out: string | null };
  const visits = new Map<string, Map<string, Visit>>();
  const visit = (thing: string, step: string, role: string, carries: boolean) => {
    const laneId = lane(thing);
    if (!laneId || !reached.has(step)) return;
    const its = visits.get(laneId) ?? new Map<string, Visit>();
    visits.set(laneId, its);
    const had = its.get(step);
    if (had) {
      if (carries && !had.out) had.out = role;
      return;
    }
    its.set(step, { step, in: role, out: carries ? role : null });
  };

  // Ports: each step's roles, and what filled them.
  const ports = new Map<string, Map<string, Port & { lines: boolean }>>();
  /** `line`: drawn into or out of it (when the thing is drawn: else it waits on it); else a reagent listed. `asked`: the role's own key. */
  const port = (step: string, side: Port["side"], role: string, thing: GraphNode, line: boolean, asked: string | null) => {
    if (!reached.has(step)) return;
    const its = ports.get(step) ?? new Map<string, Port & { lines: boolean }>();
    ports.set(step, its);
    const id = `${side}:${role}`;
    const had = its.get(id) ?? { id, side, role, asked, things: [], hidden: [], used: true, lines: false };
    if (!had.things.some((t) => t.key === thing.key)) {
      had.things.push(thing);
      if (line && !lane(thing.key)) had.hidden.push(thing);
    }
    if (line && lane(thing.key)) had.lines = true;
    had.used = !had.lines && had.hidden.length === 0;
    its.set(id, had);
  };

  for (const edge of participations) {
    const thing = state.nodes[edge.source]!;
    const role = roleOf(edge.role, edge.direction === RoleDirection.Out ? "made" : "in");
    const asked = edge.role?.trim() || null;
    if (edge.direction === RoleDirection.Out) {
      if (reached.has(thing.key)) port(edge.target, "out", role, thing, true, asked);
    } else if (edge.direction === RoleDirection.Through) {
      if (!reached.has(thing.key)) continue;
      port(edge.target, "in", role, thing, true, asked);
      // Waiting on the top port, it came from above: nothing of it leaves at the bottom.
      if (lane(thing.key)) port(edge.target, "out", role, thing, true, asked);
      visit(thing.key, edge.target, role, true);
    } else if (consumed.has(`${edge.source}@${edge.target}`)) {
      port(edge.target, "in", role, thing, true, asked);
      visit(thing.key, edge.target, role, false);
    } else port(edge.target, "in", role, thing, false, asked);
  }
  for (const edge of madeFrom) {
    const step = eventKey(edge.event);
    if (!step || !reached.has(step)) continue;
    // What it was made from goes in, where no role says so.
    if (!directionAt.has(`${edge.target}@${step}`) && reached.has(edge.target)) {
      const role = roleOf(edge.sourceRole, "from");
      port(step, "in", role, state.nodes[edge.target]!, true, edge.sourceRole?.trim() || null);
      visit(edge.target, step, role, false);
    }
    // And what was made comes out, where no role says so.
    if (!directionAt.has(`${edge.source}@${step}`)) port(step, "out", roleOf(edge.role, "made"), state.nodes[edge.source]!, true, edge.role?.trim() || null);
  }
  const stepData = new Map<string, GraphNode[]>();
  const laneData = new Map<string, GraphNode[]>();
  for (const edge of mentions) {
    const laneId = lane(edge.source);
    if (!laneId) continue;
    const step = eventKey(edge.event);
    const data = state.nodes[edge.target]!;
    if (step && reached.has(step)) {
      // Measured: in and on out, as "measured" when no role says otherwise.
      if (!visits.get(laneId)?.has(step)) {
        port(step, "in", "measured", state.nodes[edge.source]!, true, null);
        port(step, "out", "measured", state.nodes[edge.source]!, true, null);
        visit(edge.source, step, "measured", true);
      }
      if (!(stepData.get(step) ?? []).some((d) => d.key === data.key)) pushTo(stepData, step, data);
    } else if (!(laneData.get(laneId) ?? []).some((d) => d.key === data.key)) pushTo(laneData, laneId, data);
  }

  // Rows: one per moment, in order; events of unknown time last.
  const stepIds = [...ports.keys(), ...stepData.keys()].filter((key, index, all) => all.indexOf(key) === index && reached.has(key));
  const moments = new Set<string>();
  let unknown = false;
  for (const step of stepIds) {
    const when = time(step);
    if (when) moments.add(when);
    else unknown = true;
  }
  const sorted = [...moments].sort();
  const rows: Row[] = sorted.map((when, index) => {
    const before = sorted[index - 1];
    const sameDay = before && day(before) === day(when);
    return {
      index,
      at: when,
      label: sameDay ? clock(when) : day(when),
      gap: before ? gapText(new Date(when).getTime() - new Date(before).getTime()) : undefined,
    };
  });
  if (unknown) rows.push({ index: rows.length, at: null, label: "when unknown" });
  const rowIndex = new Map(sorted.map((when, index) => [when, index]));
  const rowOf = (step: string) => {
    const when = time(step);
    return when ? rowIndex.get(when)! : rows.length - 1;
  };

  // The family tree of lanes: what each was made from.
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<string>>();
  const relate = (child: string | undefined, parent: string | undefined) => {
    if (!child || !parent || child === parent) return;
    parents.set(child, (parents.get(child) ?? new Set()).add(parent));
    children.set(parent, (children.get(parent) ?? new Set()).add(child));
  };
  for (const edge of madeFrom) relate(lane(edge.source), lane(edge.target));
  for (const [thing, maker] of makerOf) {
    // Made with no "made from": it comes off whatever went into its event.
    const child = lane(thing);
    if (!child || parents.has(child)) continue;
    for (const [laneId, its] of visits) if (its.has(maker)) relate(child, laneId);
  }

  const visitsOf = (laneId: string) => [...(visits.get(laneId)?.values() ?? [])].sort((a, b) => rowOf(a.step) - rowOf(b.step));
  const makersOf = (laneId: string) =>
    laneThings
      .get(laneId)!
      .map((thing) => makerOf.get(thing.key))
      .filter((key): key is string => !!key);
  const bornOf = (laneId: string) => {
    const makers = makersOf(laneId);
    if (makers.length) return Math.min(...makers.map(rowOf)) + 0.5;
    const first = visitsOf(laneId)[0];
    return first ? rowOf(first.step) - 0.5 : -0.5;
  };
  const span = new Map(
    [...laneThings.keys()].map((id) => {
      const born = bornOf(id);
      return [id, { born, ends: Math.max(born, ...visitsOf(id).map((v) => rowOf(v.step))) }] as const;
    }),
  );
  const nameOf = (laneId: string) => laneThings.get(laneId)![0]!.name ?? "";
  const isStart = (laneId: string) => (laneThings.get(laneId)!.some((thing) => roots.has(thing.key)) ? 0 : 1);

  /*
   * Columns, in the order lanes begin. A lane takes the column of what it was
   * made from when that ended where it begins (the brain used up by the cut:
   * a slice carries straight on under it), else the nearest free one, right
   * first. A column is free again for an unrelated lane only after an empty
   * row, so two lanes one under the other are always one thing becoming the next.
   */
  const columns = new Map<string, number>();
  const taken = new Map<number, string[]>();
  const fits = (laneId: string, column: number) =>
    (taken.get(column) ?? []).every((other) => {
      const a = span.get(laneId)!;
      const b = span.get(other)!;
      if (a.born > b.ends) return parents.get(laneId)?.has(other) || a.born - b.ends >= 1.5;
      if (b.born > a.ends) return parents.get(other)?.has(laneId) || b.born - a.ends >= 1.5;
      return false;
    });
  const ids = [...laneThings.keys()].sort(
    (a, b) => span.get(a)!.born - span.get(b)!.born || isStart(a) - isStart(b) || nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }),
  );
  for (const id of ids) {
    const from = [...(parents.get(id) ?? [])].map((p) => columns.get(p)).filter((c): c is number => c !== undefined);
    const prefer = from.length ? Math.min(...from) : 0;
    let column = prefer;
    for (let step = 0; ; step++) {
      const tries = step === 0 ? [prefer] : [prefer + step, prefer - step];
      const free = tries.find((c) => fits(id, c));
      if (free !== undefined) {
        column = free;
        break;
      }
    }
    columns.set(id, column);
    taken.set(column, [...(taken.get(column) ?? []), id]);
  }

  const lanes = ids
    .map(
      (id): Lane => ({
        id,
        things: laneThings.get(id)!,
        root: laneThings.get(id)!.some((thing) => roots.has(thing.key)),
        column: columns.get(id)!,
        ...span.get(id)!,
        data: laneData.get(id) ?? [],
      }),
    )
    .sort((a, b) => a.column - b.column || a.born - b.born);
  const laneById = new Map(lanes.map((l) => [l.id, l]));

  // Lines, all downwards: a lane from its head into its first step, out of each step it carried on
  // through into the next, ending at the step it was used up in; a step into what it made.
  const links: Link[] = [];
  const outLines = new Map<string, number>();
  for (const l of lanes) {
    let from: { node: string; handle: string } | null = { node: l.id, handle: "b" };
    for (const v of visitsOf(l.id)) {
      if (!from) break;
      links.push({ id: `life:${l.id}>${v.step}`, source: from.node, sourceHandle: from.handle, target: v.step, targetHandle: `in:${v.in}`, kind: "life", lane: l.id });
      if (from.node !== l.id) outLines.set(`${from.node}|${from.handle}`, (outLines.get(`${from.node}|${from.handle}`) ?? 0) + 1);
      from = v.out ? { node: v.step, handle: `out:${v.out}` } : null;
    }
  }
  for (const l of lanes) {
    const makers = makersOf(l.id).sort((a, b) => rowOf(a) - rowOf(b));
    const maker = makers[0];
    if (!maker) continue;
    const out = [...(ports.get(maker)?.values() ?? [])].find((p) => p.side === "out" && p.things.some((thing) => l.things.some((own) => own.key === thing.key)));
    if (!out) continue;
    links.push({ id: `made:${maker}>${l.id}`, source: maker, sourceHandle: out.id, target: l.id, targetHandle: "t", kind: "made", lane: l.id });
  }
  // Several lines out of one port: each says whose it is.
  for (const link of links) {
    if (link.kind === "life" && link.source !== link.lane && (outLines.get(`${link.source}|${link.sourceHandle}`) ?? 0) > 1) link.label = laneName(laneById.get(link.lane)!);
  }

  const linked = new Set(links.flatMap((link) => [`${link.source}|${link.sourceHandle}`, `${link.target}|${link.targetHandle}`]));
  const steps = stepIds.map((id): Step => {
    const its = [...(ports.get(id)?.values() ?? [])].map(({ lines: _, ...p }) => p);
    const byRole = (a: Port, b: Port) => Number(a.used) - Number(b.used) || a.role.localeCompare(b.role);
    const drawn = new Set(links.filter((link) => link.source === id || link.target === id).map((link) => link.lane));
    // Its shape, from who went in and who came out.
    const keys = (side: Port["side"]) => new Set(its.filter((p) => p.side === side && !p.used).flatMap((p) => p.things.map((t) => t.key)));
    const went = keys("in");
    const came = keys("out");
    const through = [...went].filter((key) => came.has(key)).length;
    const born = [...came].filter((key) => !went.has(key)).length;
    const shape: StepShape =
      state.nodes[id]!.category === EventCategory.Measurement
        ? "measure"
        : born === 0
          ? through === 0 && went.size > 0
            ? "end"
            : "alter"
          : went.size === 0
            ? "create"
            : went.size >= 2 && born === 1
              ? "combine"
              : "transform";
    return {
      id,
      event: state.nodes[id]!,
      shape,
      row: rowOf(id),
      type: typeOf(state.nodes[id]!),
      ins: its.filter((p) => p.side === "in" && !p.used && (linked.has(`${id}|${p.id}`) || p.hidden.length > 0)).sort(byRole),
      outs: its.filter((p) => p.side === "out" && !p.used && (linked.has(`${id}|${p.id}`) || p.hidden.length > 0)).sort(byRole),
      used: [...new Map(its.filter((p) => p.used).flatMap((p) => p.things.map((t) => [t.key, t] as const))).values()],
      data: stepData.get(id) ?? [],
      lanes: lanes.filter((l) => drawn.has(l.id)).map((l) => l.id),
    };
  });

  // Kinds of event, coloured in the order they first happen.
  const types = new Map<string, EventType & { first: number }>();
  for (const step of [...steps].sort((a, b) => a.row - b.row)) {
    const had = types.get(step.type) ?? { key: step.type, label: step.event.name || "Unnamed", events: 0, first: step.row };
    had.events += 1;
    types.set(step.type, had);
  }

  // The start's lanes: it, its ancestors and its descendants.
  const spine = new Set<string>();
  const starts = state.roots.filter((root) => at(root)?.kind === EntityGraphNodeKind.Entity);
  const start = starts.length === 1 ? lane(starts[0]!) : undefined;
  if (start) {
    const walk = (next: Map<string, Set<string>>) => {
      const todo = [start];
      const seen = new Set<string>();
      while (todo.length) {
        const id = todo.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        spine.add(id);
        for (const n of next.get(id) ?? []) todo.push(n);
      }
    };
    walk(parents);
    walk(children);
  }

  return {
    lanes,
    rows,
    steps,
    links,
    types: [...types.values()].sort((a, b) => a.first - b.first).map(({ key, label, events }) => ({ key, label, events })),
    spine,
  };
};
