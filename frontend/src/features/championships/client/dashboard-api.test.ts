import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchChampionshipPageFromBff } from "./dashboard-api";

const fetchMock = vi.fn<typeof fetch>();

describe("browser championship BFF client", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("requests same-origin pages without browser credentials or backend URLs", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ items: [], nextCursor: null }, { status: 200 }),
    );

    await expect(
      fetchChampionshipPageFromBff("opaque cursor"),
    ).resolves.toEqual({
      kind: "loaded",
      page: { items: [], nextCursor: null },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/championships?cursor=opaque+cursor",
      expect.objectContaining({
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      }),
    );
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain("Authorization");
  });

  it("maps session expiry and malformed responses to safe UI states", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 }));
    fetchMock.mockResolvedValueOnce(Response.json({ items: "invalid" }));

    await expect(fetchChampionshipPageFromBff()).resolves.toEqual({
      kind: "unauthenticated",
    });
    await expect(fetchChampionshipPageFromBff()).resolves.toEqual({
      kind: "unavailable",
    });
  });
});
