import { describe, expect, it } from "@jest/globals";
import type { Picture, PicNode } from "../pictures";
import { boundsOf, relationsLayout, TILE } from "../phoneLayout";

const thing = (id: string): PicNode => ({ type: "thing", id, node: { key: id } as never, root: false, data: 0 });

describe("the relations on a phone", () => {
  const picture: Picture = {
    nodes: [thing("mouse"), thing("brain"), thing("slice"), thing("gfp"), thing("cell")],
    edges: [
      { id: "1", source: "mouse", target: "brain", style: "part", carries: [] },
      { id: "2", source: "brain", target: "slice", style: "part", carries: [] },
      { id: "3", source: "slice", target: "cell", style: "part", carries: [] },
      { id: "4", source: "slice", target: "gfp", style: "relation", carries: [] },
    ],
  };

  it("puts a whole a row above its parts, and a relation's ends in one row", () => {
    const boxes = relationsLayout(picture, ["slice"]);
    const row = (id: string) => boxes.get(id)!.y / TILE.row;
    expect([row("mouse"), row("brain"), row("slice"), row("gfp"), row("cell")]).toEqual([0, 1, 2, 2, 3]);
  });

  it("keeps the tiles of a row apart and centred", () => {
    const boxes = relationsLayout(picture, ["slice"]);
    const slice = boxes.get("slice")!;
    const gfp = boxes.get("gfp")!;
    expect(Math.abs(slice.x - gfp.x)).toBeGreaterThanOrEqual(TILE.width + TILE.gap);
    expect(slice.x + gfp.x + TILE.width).toBeCloseTo(0);
    expect(boundsOf(boxes.values()).height).toBe(3 * TILE.row + TILE.height);
  });
});
