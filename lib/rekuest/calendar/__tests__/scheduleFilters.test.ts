import { describe, expect, it, jest } from "@jest/globals";

import { AgentKind } from "@/lib/rekuest/api/graphql";
import { ALL, scheduleFilters } from "../scheduleFilters";

// Hoisted above the imports by babel-jest.
jest.mock("@/lib/rekuest/funcs", () => ({}));

describe("scheduleFilters", () => {
  it("shows everything with no filter", () => {
    expect(scheduleFilters(null, null)).toEqual([{}]);
  });
  it("narrows to what involves one person or app", () => {
    expect(scheduleFilters("p1", null)).toEqual([{ involving: ["p1"] }]);
    expect(scheduleFilters(null, ALL)).toEqual([{ agentKinds: [AgentKind.Websocket, AgentKind.Webhook] }]);
  });
  it("adds a person and an app up, a query each", () => {
    expect(scheduleFilters("p1", "a1")).toEqual([{ involving: ["p1"] }, { involving: ["a1"] }]);
    expect(scheduleFilters(ALL, "a1")).toEqual([{ agentKinds: [AgentKind.Human] }, { involving: ["a1"] }]);
  });
  it("narrows every query by a thing", () => {
    expect(scheduleFilters(null, null, "t1")).toEqual([{ involving: ["t1"] }]);
    expect(scheduleFilters("p1", ALL, "t1")).toEqual([
      { involving: ["p1", "t1"] },
      { agentKinds: [AgentKind.Websocket, AgentKind.Webhook], involving: ["t1"] },
    ]);
  });
});
