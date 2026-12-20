import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@/lib/rekuest/funcs", () => ({}));
jest.mock("@/lib/mikro/funcs", () => ({}));
jest.mock("@/lib/alpaka/funcs", () => ({}));
jest.mock("@/lib/lok/funcs", () => ({}));

import { findOptionSource } from "../options";

const clientAnswering = (data: unknown) => {
  const query = jest.fn(async (_options: unknown) => ({ data }));
  return { client: { query } as any, query };
};

describe("option sources", () => {
  it("lists every structure pokket opens a page for", () => {
    for (const identifier of [
      "@mikro/lens",
      "@mikro/entity",
      "@mikro/entitykind",
      "@mikro/file",
      "@mikro/folder",
      "@mikro/tabledataset",
      "@mikro/storage",
      "@rekuest/action",
      "@rekuest/task",
      "@alpaka/room",
    ]) {
      expect(findOptionSource(identifier)).toBeDefined();
    }
  });

  it("asks a page of a listing by text and names unnamed rows", async () => {
    const { client, query } = clientAnswering({ lenses: [{ id: "4", name: null }, { id: "5", name: "Max" }] });
    const options = await findOptionSource("@mikro/lens")!.search(client, { search: "ma", limit: 25, offset: 50 });
    expect(options).toEqual([
      { value: "4", label: "Unnamed lens (4)", description: undefined },
      { value: "5", label: "Max", description: undefined },
    ]);
    expect((query.mock.calls[0][0] as any).variables).toMatchObject({
      filters: { search: "ma" },
      pagination: { limit: 25, offset: 50 },
    });
  });

  it("resolves held ids in one page, whatever is typed", async () => {
    const { client, query } = clientAnswering({ entities: [{ id: "7", name: "Mouse", kind: { label: "Animal" } }] });
    const options = await findOptionSource("@mikro/entity")!.search(client, { values: ["7"], search: "x" });
    expect(options).toEqual([{ value: "7", label: "Mouse", description: "Animal" }]);
    expect((query.mock.calls[0][0] as any).variables).toMatchObject({ filters: { ids: ["7"] }, pagination: { limit: 1, offset: 0 } });
  });
});
