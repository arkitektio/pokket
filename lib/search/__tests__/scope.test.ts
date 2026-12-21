import { describe, expect, it } from "@jest/globals";
import { isDetailPath, searchScope, searchTypeFor } from "../scope";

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

describe("searchTypeFor", () => {
  it("searches datasets on the dataset list and on one dataset", () => {
    expect(searchTypeFor("/mikro/arraydatasets")?.key).toBe("arraydatasets");
    expect(searchTypeFor("/mikro/arraydatasets/42")?.key).toBe("arraydatasets");
    expect(searchTypeFor("/mikro/arraydatasets/derived/42")?.key).toBe("arraydatasets");
  });
  it("searches a kind's things on that kind's pages", () => {
    expect(searchTypeFor("/mikro/entitykinds/7")).toEqual({ key: "kindentities", label: "This kind", kindId: "7" });
    expect(searchTypeFor("/mikro/entitykinds/schema/7")?.kindId).toBe("7");
    expect(searchTypeFor("/mikro/entitykinds")?.key).toBe("entitykinds");
  });
  it("narrows other modules the same way", () => {
    expect(searchTypeFor("/agents/3")?.key).toBe("agents");
    expect(searchTypeFor("/bank/transaction/9")?.key).toBe("transactions");
    expect(searchTypeFor("/alpaka/rooms/1")?.key).toBe("rooms");
    expect(searchTypeFor("/elektro/experiments")?.key).toBe("elektro-experiments");
    expect(searchTypeFor("/stream/5")?.key).toBe("streams");
  });
  it("leaves other pages to their module", () => {
    expect(searchTypeFor("/mikro")).toBeNull();
    expect(searchTypeFor("/mail/thread/3")).toBeNull();
  });
});
