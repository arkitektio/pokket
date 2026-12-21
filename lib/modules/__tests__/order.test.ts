import { describe, expect, it } from "@jest/globals";
import { isModuleOn, parseKeys, sortByOrder, toggleOff } from "../order";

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

const on = (list: { key: string }[], off: string[]) => keys(list.filter((item) => isModuleOn(item.key, off)));

describe("modules turned off", () => {
  it("has every module on by default, and new ones too", () => {
    expect(on(items, [])).toEqual(["mail", "tasks", "mikro", "chat"]);
    expect(isModuleOn("calendar", ["tasks"])).toBe(true);
  });

  it("leaves out the ones turned off, keeping the order", () => {
    expect(on(sortByOrder(items, ["chat", "mail"]), ["mail", "mikro"])).toEqual(["chat", "tasks"]);
  });

  it("never turns Home or Settings off", () => {
    expect(toggleOff([], "settings", false)).toEqual([]);
    expect(isModuleOn("settings", ["settings"])).toBe(true);
    expect(on([{ key: "home" }, { key: "settings" }, { key: "mail" }], ["home", "settings", "mail"])).toEqual(["home", "settings"]);
  });

  it("turns one off and on again, each key once", () => {
    const off = toggleOff(toggleOff([], "mail", false), "mail", false);
    expect(off).toEqual(["mail"]);
    expect(toggleOff(off, "mail", true)).toEqual([]);
  });
});

describe("parseKeys", () => {
  it("reads a stored list of keys", () => {
    expect(parseKeys(JSON.stringify(["mikro", "mail"]))).toEqual(["mikro", "mail"]);
  });

  it("loads nothing from nothing, broken JSON or another shape", () => {
    expect(parseKeys(null)).toBeNull();
    expect(parseKeys("")).toBeNull();
    expect(parseKeys("{not json")).toBeNull();
    expect(parseKeys(JSON.stringify({ order: ["mail"] }))).toBeNull();
    expect(parseKeys(JSON.stringify(["mail", 3]))).toBeNull();
  });
});
