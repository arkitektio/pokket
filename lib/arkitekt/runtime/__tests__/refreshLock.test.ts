import { describe, expect, it } from "@jest/globals";
import { withRefreshLock } from "../refreshLock";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("withRefreshLock", () => {
  it("runs refreshes of one login one after another", async () => {
    const order: string[] = [];
    let release!: () => void;
    const first = withRefreshLock("org", async () => {
      order.push("first starts");
      await new Promise<void>((resolve) => (release = resolve));
      order.push("first ends");
      return 1;
    });
    const second = withRefreshLock("org", async () => {
      order.push("second starts");
      return 2;
    });
    await tick();
    expect(order).toEqual(["first starts"]);
    release();
    expect(await Promise.all([first, second])).toEqual([1, 2]);
    expect(order).toEqual(["first starts", "first ends", "second starts"]);
  });

  it("goes on after a failed refresh, and keeps logins apart", async () => {
    const failed = withRefreshLock("org", async () => {
      throw new Error("turned down");
    });
    await expect(failed).rejects.toThrow("turned down");
    await expect(withRefreshLock("org", async () => "next")).resolves.toBe("next");

    let release!: () => void;
    void withRefreshLock("a", () => new Promise<void>((resolve) => (release = resolve)));
    await expect(withRefreshLock("b", async () => "b")).resolves.toBe("b");
    release();
  });
});
