import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import {
  createChampionshipCategory,
  fetchAllChampionshipCategories,
  fetchChampionshipCategory,
  fetchChampionshipCategoryPage,
  removeChampionshipCategory,
  updateChampionshipCategory,
} from "./api";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/quarkus-client", () => ({ quarkusFetch: vi.fn() }));
vi.mock("@/lib/http/api-error", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(
      readonly kind: string,
      readonly code?: string,
    ) {
      super(kind);
    }
  },
  mapResponseError: vi.fn((status: number, code?: string) => {
    if (status === 409) return new ChampionshipApiError("conflict", code);
    if (status === 412) return new ChampionshipApiError("stale-version", code);
    if (status === 403) return new ChampionshipApiError("forbidden", code);
    return new ChampionshipApiError("unavailable", code);
  }),
}));

const authorizedFetchMock = vi.mocked(quarkusFetch);
const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const category = {
  id: categoryId,
  championshipId,
  name: "Sub-15",
  teamCount: 0,
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 4,
};

function response(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}

describe("server-only championship categories API", () => {
  beforeEach(() => authorizedFetchMock.mockReset());

  it("lists categories with opaque cursor and literal partial search", async () => {
    authorizedFetchMock.mockResolvedValue(
      response({ items: [category], nextCursor: "opaque-next" }),
    );

    const page = await fetchChampionshipCategoryPage(championshipId, {
      query: "A_%",
      cursor: "opaque-cursor",
      limit: 20,
    });

    expect(page.items).toEqual([category]);
    const url = authorizedFetchMock.mock.calls[0]?.[0];
    expect(url).toContain("/categories?");
    expect(new URLSearchParams(url?.split("?")[1]).get("q")).toBe("A_%");
    expect(new URLSearchParams(url?.split("?")[1]).get("cursor")).toBe(
      "opaque-cursor",
    );
    expect(new URLSearchParams(url?.split("?")[1]).get("limit")).toBe("20");
  });

  it("rejects invalid cursor, limit, query and resource IDs before backend access", async () => {
    await expect(
      fetchChampionshipCategoryPage(championshipId, { limit: 101 }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipCategoryPage(championshipId, {
        cursor: "x".repeat(257),
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipCategoryPage(championshipId, { query: " " }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(fetchChampionshipCategoryPage("bad-id")).rejects.toMatchObject(
      { kind: "not-found" },
    );
    await expect(
      fetchChampionshipCategory(championshipId, "bad-id"),
    ).rejects.toMatchObject({ kind: "not-found" });
    expect(authorizedFetchMock).not.toHaveBeenCalled();
  });

  it("loads category options through every bounded cursor page", async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      ...category,
      id: `22222222-2222-4222-8222-${String(index).padStart(12, "0")}`,
      name: `Category ${index}`,
    }));
    const lastCategory = { ...category, name: "Category 100" };
    authorizedFetchMock
      .mockResolvedValueOnce(
        response({ items: firstPage, nextCursor: "next-page" }),
      )
      .mockResolvedValueOnce(
        response({ items: [lastCategory], nextCursor: null }),
      );

    const result = await fetchAllChampionshipCategories(championshipId);

    expect(result).toHaveLength(101);
    expect(result.at(-1)).toEqual(lastCategory);
    expect(authorizedFetchMock).toHaveBeenCalledTimes(2);
    expect(authorizedFetchMock.mock.calls[0]?.[0]).toContain("limit=100");
    expect(authorizedFetchMock.mock.calls[1]?.[0]).toContain(
      "cursor=next-page",
    );
  });

  it("loads category details only when the entity and ETag match", async () => {
    authorizedFetchMock.mockResolvedValue(
      response(category, 200, { ETag: '"4"' }),
    );
    await expect(
      fetchChampionshipCategory(championshipId, categoryId),
    ).resolves.toMatchObject({ category, etag: '"4"' });
    authorizedFetchMock.mockResolvedValue(
      response(category, 200, { ETag: '"3"' }),
    );
    await expect(
      fetchChampionshipCategory(championshipId, categoryId),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("creates categories with the explicit request and validates ETag", async () => {
    authorizedFetchMock.mockResolvedValue(
      response(category, 201, { ETag: '"4"' }),
    );
    const result = await createChampionshipCategory(
      championshipId,
      "Sub-15",
      "Organização do torneio",
    );
    expect(result.category).toEqual(category);
    expect(authorizedFetchMock).toHaveBeenCalledWith(
      `/api/v1/championships/${championshipId}/categories`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Sub-15",
          justification: "Organização do torneio",
        }),
      },
    );
  });

  it("sends If-Match on category updates and maps stale versions", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(response(category, 200, { ETag: '"4"' }))
      .mockResolvedValueOnce(
        response({ code: "CATEGORY_NAME_ALREADY_EXISTS" }, 409, {
          "Content-Type": "application/problem+json",
        }),
      )
      .mockResolvedValueOnce(
        response({ code: "CATEGORY_HAS_DEPENDENCIES" }, 409, {
          "Content-Type": "application/problem+json",
        }),
      );
    await updateChampionshipCategory(
      championshipId,
      categoryId,
      3,
      "Sub-15",
      "Correção do cadastro",
    );
    await expect(
      updateChampionshipCategory(
        championshipId,
        categoryId,
        3,
        "Sub-15",
        "Motivo",
      ),
    ).rejects.toMatchObject({
      kind: "conflict",
      code: "CATEGORY_NAME_ALREADY_EXISTS",
    });
    await expect(
      removeChampionshipCategory(championshipId, categoryId, 4, "Motivo"),
    ).rejects.toMatchObject({
      kind: "conflict",
      code: "CATEGORY_HAS_DEPENDENCIES",
    });
    expect(authorizedFetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      headers: { "If-Match": '"3"', "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Sub-15",
        justification: "Correção do cadastro",
      }),
    });
    expect(authorizedFetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "POST",
      headers: { "If-Match": '"4"', "Content-Type": "application/json" },
    });
  });

  it("removes through the approved POST removal contract and maps stale preconditions", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 412 }));
    await removeChampionshipCategory(
      championshipId,
      categoryId,
      4,
      "Encerramento da categoria",
    );
    await expect(
      removeChampionshipCategory(championshipId, categoryId, 3, "Motivo"),
    ).rejects.toBeInstanceOf(ChampionshipApiError);
    expect(authorizedFetchMock.mock.calls[0]?.[0]).toBe(
      `/api/v1/championships/${championshipId}/categories/${categoryId}/removal`,
    );
    expect(authorizedFetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { "If-Match": '"4"' },
      body: JSON.stringify({ justification: "Encerramento da categoria" }),
    });
  });
});
