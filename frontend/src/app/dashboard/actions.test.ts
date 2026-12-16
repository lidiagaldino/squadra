import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchChampionshipPage } from "@/lib/api/championships";
import {
  loadChampionshipPageAction,
  retryChampionshipListingAction,
} from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/api/championships", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  fetchChampionshipPage: vi.fn(),
}));

const fetchPageMock = vi.mocked(fetchChampionshipPage);

describe("server-side championship listing actions", () => {
  beforeEach(() => fetchPageMock.mockReset());

  it("loads a requested cursor page through the server API client", async () => {
    const page = { items: [], nextCursor: null };
    fetchPageMock.mockResolvedValue(page);

    await expect(loadChampionshipPageAction("opaque-cursor")).resolves.toEqual({
      kind: "loaded",
      page,
    });
    expect(fetchPageMock).toHaveBeenCalledWith("opaque-cursor");
  });

  it("rejects oversized cursor input without making a backend request", async () => {
    await expect(loadChampionshipPageAction("x".repeat(257))).resolves.toEqual({
      kind: "unavailable",
    });
    expect(fetchPageMock).not.toHaveBeenCalled();
  });

  it("retries the first page without forwarding a cursor", async () => {
    const page = { items: [], nextCursor: null };
    fetchPageMock.mockResolvedValue(page);

    await expect(retryChampionshipListingAction()).resolves.toEqual({
      kind: "loaded",
      page,
    });
    expect(fetchPageMock).toHaveBeenCalledWith(undefined);
  });
});
