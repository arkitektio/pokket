import type { Lanes, Step } from "./lineageLanes";
import type { Picture } from "./pictures";

/**
 * Where the two graphs' tiles stand on a phone. orkestrator spreads the
 * relations with a force layout and draws both with React Flow; a phone is
 * narrow and has neither, so:
 *
 * - RELATIONS in layers: a whole above its parts, a relation's two ends in one
 *   row, each row ordered under what it joins above, centred on zero.
 * - LINEAGE as `lineageLanes` lays it out (a lane per thing, a row per moment),
 *   at phone sizes.
 *
 * Every box is its top-left corner and its size; lines join a box's bottom to
 * another's top.
 */

export type Box = { x: number; y: number; width: number; height: number };

export const TILE = { width: 148, height: 50, gap: 16, row: 104 };

/** The relations' tiles, in layers. */
export const relationsLayout = (picture: Picture, roots: readonly string[]): Map<string, Box> => {
  const ids = picture.nodes.map((node) => node.id);
  const level = new Map<string, number>();
  const neighbours = new Map<string, { id: string; step: number }[]>(ids.map((id) => [id, []]));
  for (const edge of picture.edges) {
    // A part sits a row under its whole; a relation's ends share a row.
    const step = edge.style === "part" ? 1 : 0;
    neighbours.get(edge.source)?.push({ id: edge.target, step });
    neighbours.get(edge.target)?.push({ id: edge.source, step: -step });
  }
  const starts = [...ids.filter((id) => roots.includes(id)), ...ids];
  for (const start of starts) {
    if (level.has(start)) continue;
    level.set(start, 0);
    const queue = [start];
    while (queue.length) {
      const at = queue.shift()!;
      for (const { id, step } of neighbours.get(at) ?? []) {
        if (level.has(id)) continue;
        level.set(id, level.get(at)! + step);
        queue.push(id);
      }
    }
  }
  const top = Math.min(0, ...level.values());
  const rows = new Map<number, string[]>();
  for (const id of ids) {
    const row = level.get(id)! - top;
    rows.set(row, [...(rows.get(row) ?? []), id]);
  }

  const boxes = new Map<string, Box>();
  const centre = (id: string) => {
    const box = boxes.get(id);
    return box ? box.x + box.width / 2 : null;
  };
  for (const row of [...rows.keys()].sort((a, b) => a - b)) {
    const order = rows
      .get(row)!
      .map((id, index) => {
        const placed = (neighbours.get(id) ?? []).map((n) => centre(n.id)).filter((x): x is number => x !== null);
        const under = placed.length ? placed.reduce((sum, x) => sum + x, 0) / placed.length : null;
        return { id, under, root: roots.includes(id), index };
      })
      // Under what it joins above; the start first among what joins nothing yet.
      .sort((a, b) => (a.under ?? 0) - (b.under ?? 0) || Number(b.root) - Number(a.root) || a.index - b.index);
    const width = order.length * TILE.width + (order.length - 1) * TILE.gap;
    order.forEach(({ id }, index) =>
      boxes.set(id, { x: -width / 2 + index * (TILE.width + TILE.gap), y: row * TILE.row, width: TILE.width, height: TILE.height }),
    );
  }
  return boxes;
};

export const LANE = { width: 136, tile: 120, head: 34, step: 46, row: 100, port: 70 };

/** A step is as wide as its widest row of ports. */
export const stepWidth = (step: Pick<Step, "ins" | "outs">) => Math.max(LANE.tile + 12, Math.max(step.ins.length, step.outs.length) * LANE.port + 12);

/** The centre line of a row (heads sit on half rows: under the event that made them, above their first). */
export const rowY = (row: number) => (row + 1) * LANE.row;

export type LineageLayout = {
  boxes: Map<string, Box>;
  /** Where a line leaves (`out`) or enters (`in`) a box: a port's own spot on a step, else the middle. */
  handle: (id: string, handle: string | undefined, side: "in" | "out") => { x: number; y: number } | null;
};

/** The lineage's heads and steps where `lineageLanes` puts them; steps of one moment kept apart. */
export const lineageLayout = (lanes: Lanes): LineageLayout => {
  const left = lanes.lanes.length ? Math.min(...lanes.lanes.map((lane) => lane.column)) : 0;
  const laneX = (column: number) => (column - left) * LANE.width + (LANE.width - LANE.tile) / 2;
  const laneById = new Map(lanes.lanes.map((lane) => [lane.id, lane]));
  const boxes = new Map<string, Box>();
  for (const lane of lanes.lanes) {
    boxes.set(lane.id, { x: laneX(lane.column), y: rowY(lane.born) - LANE.head / 2, width: LANE.tile, height: LANE.head });
  }
  const centreOf = (laneId: string) => {
    const lane = laneById.get(laneId);
    return lane ? laneX(lane.column) + LANE.tile / 2 : LANE.tile / 2;
  };
  const byRow = new Map<number, Step[]>();
  for (const step of lanes.steps) byRow.set(step.row, [...(byRow.get(step.row) ?? []), step]);
  for (const [row, steps] of byRow) {
    const placed = steps
      .map((step) => ({ step, centre: step.lanes.length ? step.lanes.reduce((sum, id) => sum + centreOf(id), 0) / step.lanes.length : LANE.tile / 2 }))
      .sort((a, b) => a.centre - b.centre);
    let edge = -Infinity;
    for (const { step, centre } of placed) {
      const width = stepWidth(step);
      const x = Math.max(centre - width / 2, edge + 16);
      boxes.set(step.id, { x, y: rowY(row) - LANE.step / 2, width, height: LANE.step });
      edge = x + width;
    }
  }
  const stepById = new Map(lanes.steps.map((step) => [step.id, step]));
  const handle = (id: string, handleId: string | undefined, side: "in" | "out") => {
    const box = boxes.get(id);
    if (!box) return null;
    const y = side === "out" ? box.y + box.height : box.y;
    const step = stepById.get(id);
    const ports = step ? (side === "out" ? step.outs : step.ins) : [];
    const index = handleId ? ports.findIndex((port) => port.id === handleId) : -1;
    if (index < 0) return { x: box.x + box.width / 2, y };
    // The ports spread evenly across the step.
    const slot = box.width / ports.length;
    return { x: box.x + slot * index + slot / 2, y };
  };
  return { boxes, handle };
};

/** The smallest box around all of them. */
export const boundsOf = (boxes: Iterable<Box>): Box => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }
  return Number.isFinite(minX) ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : { x: 0, y: 0, width: 0, height: 0 };
};
