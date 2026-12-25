import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/mikro/funcs", () => ({}));

/* eslint-disable import/first */
import cases from "../route.fixtures.json";
import type { PathLike } from "../recorded";
import { routeAt, type Standing } from "../route";
/* eslint-enable import/first */

type Said = { on?: boolean; in_beam?: boolean; slot?: string; open?: boolean; power?: number; intensity?: number };

/**
 * `route.fixtures.json` is what mikro's own `recordkit.route` answered for these
 * paths and settings, most of them made up at random: the two must never part.
 */
describe("routeAt goes the way the server does", () => {
  for (const { name, path, answers } of cases) {
    it(name, () => {
      for (const { said, recordedBy, elements, edges } of answers) {
        const standings = new Map(
          Object.entries(said as Record<string, Said>).map(([id, one]): [string, Standing] => [
            id,
            {
              inBeam: one.in_beam ?? null,
              gave: one.power === 0 || one.intensity === 0 ? false : (one.on ?? null),
              slot: one.slot ?? null,
              open: one.open ?? null,
            },
          ]),
        );
        const route = routeAt(path as PathLike, standings, recordedBy);
        const where = JSON.stringify({ said, recordedBy });
        expect({ where, elements: route.elements.map((one) => [one.id, one.slot?.piece?.id ?? null]) }).toEqual({ where, elements });
        const plain = route.edges.map(({ source, target, roles, via }) => ({
          source,
          target,
          roles: [...(roles ?? [])],
          via: via ?? null,
        }));
        expect({ where, edges: plain }).toEqual({ where, edges });
      }
    });
  }
});
