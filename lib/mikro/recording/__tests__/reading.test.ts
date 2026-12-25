import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import type { AxisCoords } from "../coords";
import { allOf, type Extent, type ValueAnswer } from "../axisValue";
import { hasUnknown, isHold, isRead, place, type BlockLike, type ClaimLike } from "../blocks";
import cases from "../reading.fixtures.json";
import { readoutsAt } from "../reading";
import type { PathLike } from "../recorded";
import { routeAt, standingsFor } from "../route";
import paths from "../route.fixtures.json";
/* eslint-enable import/first */

/**
 * `reading.fixtures.json` is what mikro's own `recordkit.reading` answered for
 * these recordings, made up at random: the two must never part.
 */

const DATASET: Extent = { t: allOf(6), c: allOf(2), z: allOf(3), y: allOf(4), x: allOf(4) };

/** Rounded: the two add up in another order. */
const near = (number: number | null) => (number === null ? null : Number(number.toPrecision(9)) + 0);
const plain = (answer: ValueAnswer | null) =>
  answer && {
    scalar:
      answer.scalar && "number" in answer.scalar
        ? { ...answer.scalar, number: near(answer.scalar.number) }
        : answer.scalar,
    needs: [...answer.needs],
    lookup: null,
    knownBy: answer.knownBy,
  };

type Told = (typeof cases)[number]["answers"][number]["readouts"][number];

const asTold = (one: Told) => ({
  ...one,
  start: near(one.start),
  end: near(one.end),
  duration: plain(one.duration as ValueAnswer | null),
  held: one.held.map((held) => ({
    ...held,
    duration: plain(held.duration as ValueAnswer | null),
    untilRead: near(held.untilRead),
    settings: Object.fromEntries(
      Object.entries(held.settings).map(([name, answer]) => [name, plain(answer as unknown as ValueAnswer)]),
    ),
  })),
  stated: one.stated.map((claim) => ({ ...claim, answer: plain(claim.answer as unknown as ValueAnswer) })),
});

describe("a recording is read as the server reads it", () => {
  cases.forEach(({ path, centred, blocks, stated, answers }, index) => {
    it(`recording ${index}, by ${path}`, () => {
      const placed = place(
        blocks as unknown as BlockLike[],
        DATASET,
        (one) => centred && (isHold(one) || isRead(one)),
      );
      const recorded = paths.find((one) => one.name === path)!.path as PathLike;
      for (const { at, readouts } of answers) {
        const found = readoutsAt(placed, at as unknown as AxisCoords, DATASET, stated as unknown as ClaimLike[]).map((readout) => {
          const { standings, roles } = standingsFor(placed, readout);
          const route = routeAt(recorded, standings, readout.part, roles);
          return {
            block: readout.read.block.index,
            part: readout.part,
            start: near(readout.start),
            end: near(readout.end),
            duration: plain(readout.duration),
            needs: readout.needs,
            unsaid: readout.unsaid,
            calculated: readout.calculated,
            held: readout.held.map(({ block, part, relation, role, duration, untilRead, settings }) => ({
              block,
              part,
              relation,
              role,
              duration: plain(duration),
              untilRead: near(untilRead),
              settings: Object.fromEntries([...settings].map(([name, answer]) => [name, plain(answer)])),
            })),
            stated: readout.stated.map(({ answer, ...claim }) => ({ ...claim, answer: plain(answer) })),
            elements: route.elements.map((one) => [one.id, one.slot?.piece?.id ?? null]),
            edges: route.edges.map(({ source, target, roles, via }) => ({
              source,
              target,
              roles: [...(roles ?? [])],
              via: via ?? null,
            })),
          };
        });
        expect({ at, found }).toEqual({ at, found: readouts.map(asTold) });
      }
    });
  });
});

describe("a block this version does not know", () => {
  it("is noticed, and what is around and in it is still read", () => {
    const blocks: BlockLike[] = [
      { __typename: "RecordedLoop", index: 0, where: [], over: [{ axis: "z" }], how: "IN_TURN" as never },
      { __typename: "RecordedWhirl", index: 1, parent: 0, where: [] },
      { __typename: "RecordedRead", index: 2, parent: 1, where: [], part: "camera", gives: ["y", "x"] },
    ];
    const placed = place(blocks, DATASET);
    expect(hasUnknown(placed)).toBe(true);
    expect(readoutsAt(placed, { z: 1 }, DATASET).map((one) => one.part)).toEqual(["camera"]);
  });
});
