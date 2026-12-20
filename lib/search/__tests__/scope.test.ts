import { describe, expect, it } from "@jest/globals";
import { searchScope } from "../scope";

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
