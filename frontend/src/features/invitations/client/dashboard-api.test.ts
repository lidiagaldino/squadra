import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchReceivedInvitationPageFromBff } from "./dashboard-api";

const fetchMock = vi.fn<typeof fetch>();

describe("browser invitation BFF client", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("loads invitation pages through the same-origin route", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ items: [], nextCursor: null }, { status: 200 }),
    );

    await expect(
      fetchReceivedInvitationPageFromBff("cursor-1"),
    ).resolves.toEqual({
      kind: "loaded",
      page: { items: [], nextCursor: null },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me/invitations?cursor=cursor-1",
      expect.objectContaining({
        credentials: "same-origin",
        cache: "no-store",
      }),
    );
  });

  it("returns unavailable for failed requests without attempting a mutation retry", async () => {
    fetchMock.mockRejectedValue(new Error("network failure"));

    await expect(fetchReceivedInvitationPageFromBff()).resolves.toEqual({
      kind: "unavailable",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
