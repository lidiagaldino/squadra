import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import {
  createChampionshipTeam,
  fetchChampionshipTeam,
  fetchChampionshipTeamPage,
  removeChampionshipTeam,
  updateChampionshipTeam,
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

const fetchMock = vi.mocked(quarkusFetch);
const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const team = {
  id: teamId,
  championshipId,
  categoryId,
  name: "Águias FC",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 3,
};

function response(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}

describe("server-only championship teams API", () => {
  beforeEach(() => fetchMock.mockReset());

  it("lists teams with category, literal query and cursor filters", async () => {
    fetchMock.mockResolvedValue(
      response({ items: [team], nextCursor: "next-page" }),
    );
    const page = await fetchChampionshipTeamPage(championshipId, {
      categoryId,
      query: "Ág_%",
      cursor: "opaque-cursor",
      limit: 20,
    });
    expect(page.items).toEqual([team]);
    const url = fetchMock.mock.calls[0]?.[0] ?? "";
    const params = new URLSearchParams(url.split("?")[1]);
    expect(url).toContain("/teams?");
    expect(params.get("categoryId")).toBe(categoryId);
    expect(params.get("q")).toBe("Ág_%");
    expect(params.get("cursor")).toBe("opaque-cursor");
    expect(params.get("limit")).toBe("20");
  });

  it("rejects invalid IDs, cursor, query and page size before backend access", async () => {
    await expect(fetchChampionshipTeamPage("bad-id")).rejects.toMatchObject({
      kind: "not-found",
    });
    await expect(
      fetchChampionshipTeamPage(championshipId, { categoryId: "bad-id" }),
    ).rejects.toMatchObject({ kind: "not-found" });
    await expect(
      fetchChampionshipTeamPage(championshipId, { limit: 101 }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipTeamPage(championshipId, { cursor: "x".repeat(257) }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipTeamPage(championshipId, { query: " " }),
    ).rejects.toMatchObject({ kind: "invalid" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks the team scope and ETag when fetching details", async () => {
    fetchMock.mockResolvedValue(response(team, 200, { ETag: '"3"' }));
    await expect(
      fetchChampionshipTeam(championshipId, categoryId, teamId),
    ).resolves.toMatchObject({ team, etag: '"3"' });
    fetchMock.mockResolvedValue(response(team, 200, { ETag: '"2"' }));
    await expect(
      fetchChampionshipTeam(championshipId, categoryId, teamId),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("creates with the approved DTO and verifies the returned committed ETag", async () => {
    fetchMock.mockResolvedValue(response(team, 201, { ETag: '"3"' }));
    await expect(
      createChampionshipTeam(
        championshipId,
        categoryId,
        "Águias FC",
        "Cadastro inicial",
      ),
    ).resolves.toMatchObject({ team, etag: '"3"' });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/championships/${championshipId}/categories/${categoryId}/teams`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Águias FC",
          justification: "Cadastro inicial",
        }),
      },
    );
  });

  it("updates with If-Match and returns the backend committed version", async () => {
    fetchMock.mockResolvedValue(
      response({ ...team, version: 4 }, 200, { ETag: '"4"' }),
    );
    const result = await updateChampionshipTeam(
      championshipId,
      categoryId,
      teamId,
      3,
      "Águias Femininas",
      "Nome corrigido",
    );
    expect(result).toMatchObject({ team: { version: 4 }, etag: '"4"' });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      headers: { "If-Match": '"3"' },
      body: JSON.stringify({
        name: "Águias Femininas",
        justification: "Nome corrigido",
      }),
    });
  });

  it("maps duplicate conflicts, stale versions and sends removal preconditions", async () => {
    fetchMock.mockResolvedValueOnce(
      response({ code: "TEAM_NAME_ALREADY_EXISTS" }, 409),
    );
    await expect(
      createChampionshipTeam(
        championshipId,
        categoryId,
        "Águias FC",
        "Cadastro",
      ),
    ).rejects.toMatchObject({
      kind: "conflict",
      code: "TEAM_NAME_ALREADY_EXISTS",
    });
    fetchMock.mockResolvedValueOnce(response({}, 412));
    await expect(
      updateChampionshipTeam(
        championshipId,
        categoryId,
        teamId,
        2,
        "Novo nome",
        "Alteração",
      ),
    ).rejects.toMatchObject({ kind: "stale-version" });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await removeChampionshipTeam(
      championshipId,
      categoryId,
      teamId,
      3,
      "Cadastro duplicado",
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      `/api/v1/championships/${championshipId}/categories/${categoryId}/teams/${teamId}/removal`,
    );
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "POST",
      headers: { "If-Match": '"3"' },
      body: JSON.stringify({ justification: "Cadastro duplicado" }),
    });
  });
});
