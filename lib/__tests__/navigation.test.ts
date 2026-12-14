import { beforeEach, describe, expect, it, jest } from "@jest/globals";

import { router } from "expo-router";
import { setPageOnShow, showPage, switchPlace } from "../navigation";

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    dismissAll: jest.fn(),
    canDismiss: jest.fn(() => true),
    back: jest.fn(),
  },
}));

describe("moving", () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    jest.mocked(router.replace).mockClear();
    jest.mocked(router.dismissAll).mockClear();
    setPageOnShow("/");
  });

  it("starts the history over at a place, so back never crosses places", () => {
    switchPlace("/mail");
    expect(router.dismissAll).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/mail");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("pushes a step inside a place, so back returns to it", () => {
    showPage("/mikro/arraydatasets");
    expect(router.push).toHaveBeenCalledWith("/mikro/arraydatasets");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("does nothing for the page already on show, however its query is spelled", () => {
    setPageOnShow("/bank?view=spending&filterLabel=A");
    switchPlace("/bank?filterLabel=A&view=spending");
    expect(router.replace).not.toHaveBeenCalled();
    switchPlace("/bank?view=income");
    expect(router.replace).toHaveBeenCalledTimes(1);
  });
});
