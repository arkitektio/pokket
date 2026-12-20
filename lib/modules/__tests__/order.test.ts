import { describe, expect, it } from "@jest/globals";
import { sortByOrder } from "../order";

const items = ["mail", "tasks", "mikro", "chat"].map((key) => ({ key }));
const keys = (list: { key: string }[]) => list.map((item) => item.key);

describe("sortByOrder", () => {
  it("keeps the catalog order without a stored one", () => {
    expect(keys(sortByOrder(items, null))).toEqual(["mail", "tasks", "mikro", "chat"]);
  });

  it("puts the named modules first, as named", () => {
    expect(keys(sortByOrder(items, ["mikro", "mail", "chat", "tasks"]))).toEqual(["mikro", "mail", "chat", "tasks"]);
  });

  it("puts modules new since sorting last, in catalog order", () => {
    expect(keys(sortByOrder(items, ["chat", "mail"]))).toEqual(["chat", "mail", "tasks", "mikro"]);
  });

  it("ignores keys this organization does not have", () => {
    expect(keys(sortByOrder(items, ["bank", "tasks"]))).toEqual(["tasks", "mail", "mikro", "chat"]);
  });
});
