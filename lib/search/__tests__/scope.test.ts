import { describe, expect, it } from "@jest/globals";
import { isDetailPath, searchScope } from "../scope";

describe("what search looks through", () => {
  it("is everything from Home's first page", () => {
    expect(searchScope("/", null, false)).toEqual({ kind: "everything" });
  });

  it("is the module shown on Home", () => {
    const scope = searchScope("/", "mikro", false);
    expect(scope.kind).toBe("module");
    expect(scope.kind === "module" && scope.module.key).toBe("mikro");
  });

  it("is the module of a page in it", () => {
    const scope = searchScope("/mail", null, false);
    expect(scope.kind === "module" && scope.module.key).toBe("mail");
  });

  it("is the page, in its module, when the page said what it offers", () => {
    const scope = searchScope("/mikro/arraydatasets/7", "mail", true);
    expect(scope.kind).toBe("page");
    expect(scope.kind === "page" && scope.module?.key).toBe("mikro");
  });

  it("is everything from a page no module has", () => {
    expect(searchScope("/somewhere/else", null, false)).toEqual({ kind: "everything" });
  });
});

describe("isDetailPath", () => {
  it("knows a page about one thing", () => {
    expect(isDetailPath("/mikro/arraydatasets/21")).toBe(true);
    expect(isDetailPath("/tasks/6f1c2a")).toBe(true);
    expect(isDetailPath("/mail/thread/abc123?box=inbox")).toBe(true);
  });

  it("leaves Home, lists and settings alone", () => {
    expect(isDetailPath("/")).toBe(false);
    expect(isDetailPath("/mail")).toBe(false);
    expect(isDetailPath("/mikro/arraydatasets")).toBe(false);
    expect(isDetailPath("/settings")).toBe(false);
  });
});
