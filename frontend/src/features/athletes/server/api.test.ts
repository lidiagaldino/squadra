import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import {
  createChampionshipAthlete,
  fetchChampionshipAthlete,
  fetchChampionshipAthletePage,
  PotentialDuplicateAthleteError,
  removeChampionshipAthlete,
  setAthletePublicRosterAuthorization,
  updateChampionshipAthlete,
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
    if (status === 404) return new ChampionshipApiError("not-found", code);
    return new ChampionshipApiError("unavailable", code);
  }),
}));

const authorizedFetchMock = vi.mocked(quarkusFetch);
const championshipId = "11111111-1111-4111-8111-111111111111";
const athleteId = "22222222-2222-4222-8222-222222222222";
const athlete = {
  id: athleteId,
  championshipId,
  fullName: "Ágata Lima",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 4,
  publicRosterAuthorized: false,
  currentAssociations: [],
};

function response(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}

describe("server-only championship athletes API", () => {
  beforeEach(() => authorizedFetchMock.mockReset());

  it("lists with bounded cursor and literal query parameters", async () => {
    authorizedFetchMock.mockResolvedValue(
      response({ items: [athlete], nextCursor: "next" }),
    );
    const page = await fetchChampionshipAthletePage(championshipId, {
      query: "A_% 😀",
      cursor: "opaque",
      limit: 20,
    });
    expect(page.items).toEqual([athlete]);
    const requestUrl = authorizedFetchMock.mock.calls[0]?.[0] as string;
    expect(new URLSearchParams(requestUrl.split("?")[1]).get("q")).toBe(
      "A_% 😀",
    );
    expect(new URLSearchParams(requestUrl.split("?")[1]).get("cursor")).toBe(
      "opaque",
    );
  });

  it("rejects invalid ids, cursor, limit and Unicode query before backend calls", async () => {
    await expect(fetchChampionshipAthletePage("bad")).rejects.toMatchObject({
      kind: "not-found",
    });
    await expect(
      fetchChampionshipAthletePage(championshipId, { limit: 101 }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipAthletePage(championshipId, { cursor: "x".repeat(257) }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipAthletePage(championshipId, { query: "😀".repeat(101) }),
    ).rejects.toMatchObject({ kind: "invalid" });
    expect(authorizedFetchMock).not.toHaveBeenCalled();
  });

  it("requires the resource ETag to match the response version", async () => {
    authorizedFetchMock.mockResolvedValue(
      response(athlete, 200, { ETag: '"4"' }),
    );
    await expect(
      fetchChampionshipAthlete(championshipId, athleteId),
    ).resolves.toMatchObject({ athlete, etag: '"4"' });
    authorizedFetchMock.mockResolvedValue(
      response(athlete, 200, { ETag: '"3"' }),
    );
    await expect(
      fetchChampionshipAthlete(championshipId, athleteId),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("requires explicit homonym confirmation and parses only the approved duplicate code", async () => {
    authorizedFetchMock.mockResolvedValue(
      response(
        {
          code: "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION",
          candidates: [
            {
              id: athleteId,
              fullName: athlete.fullName,
              currentAssociations: [],
            },
          ],
        },
        409,
      ),
    );
    await expect(
      createChampionshipAthlete(
        championshipId,
        athlete.fullName,
        "Cadastro manual",
      ),
    ).rejects.toMatchObject({
      code: "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION",
      candidates: [{ id: athleteId }],
    });
    expect(authorizedFetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        fullName: athlete.fullName,
        justification: "Cadastro manual",
        confirmEquivalentName: false,
      }),
    );
    authorizedFetchMock.mockResolvedValue(
      response(athlete, 201, { ETag: '"4"' }),
    );
    await createChampionshipAthlete(
      championshipId,
      athlete.fullName,
      "Homônima legítima",
      true,
    );
    expect(authorizedFetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({
        fullName: athlete.fullName,
        justification: "Homônima legítima",
        confirmEquivalentName: true,
      }),
    );
  });

  it("sends If-Match on updates and removals and accepts the committed version", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(
        response({ ...athlete, version: 5 }, 200, { ETag: '"5"' }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await updateChampionshipAthlete(
      championshipId,
      athleteId,
      4,
      "Ágata Lima Silva",
      "Corrigir cadastro",
      false,
    );
    await removeChampionshipAthlete(
      championshipId,
      athleteId,
      5,
      "Cadastro solicitado para exclusão",
    );
    expect(authorizedFetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      headers: { "If-Match": '"4"' },
    });
    expect(authorizedFetchMock.mock.calls[1]?.[0]).toContain(
      `/athletes/${athleteId}/removal`,
    );
    expect(authorizedFetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      headers: { "If-Match": '"5"' },
    });
  });

  it("does not classify another business conflict as a duplicate warning", async () => {
    authorizedFetchMock.mockResolvedValue(
      response({ code: "ATHLETE_HAS_DEPENDENCIES" }, 409),
    );
    await expect(
      removeChampionshipAthlete(
        championshipId,
        athleteId,
        4,
        "Remover cadastro",
      ),
    ).rejects.toMatchObject({
      kind: "conflict",
      code: "ATHLETE_HAS_DEPENDENCIES",
    });
    expect(authorizedFetchMock).toHaveBeenCalledOnce();
    expect(PotentialDuplicateAthleteError).toBeDefined();
    expect(ChampionshipApiError).toBeDefined();
  });

  it("sets public authorization server-side with both attestations and committed ETag", async () => {
    authorizedFetchMock.mockResolvedValue(
      response({ athleteId, authorized: true, version: 5 }, 200, {
        ETag: '"5"',
      }),
    );
    await expect(
      setAthletePublicRosterAuthorization(championshipId, athleteId, 4, {
        authorized: true,
        attestsAdultEligibility: true,
        attestsAuthorizationObtained: true,
        justification: "Autorização confirmada",
      }),
    ).resolves.toEqual({
      athleteId,
      authorized: true,
      version: 5,
      etag: '"5"',
    });
    expect(authorizedFetchMock).toHaveBeenCalledWith(
      `/api/v1/championships/${championshipId}/athletes/${athleteId}/public-authorization`,
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ "If-Match": '"4"' }),
        body: JSON.stringify({
          authorized: true,
          attestsAdultEligibility: true,
          attestsAuthorizationObtained: true,
          justification: "Autorização confirmada",
        }),
      }),
    );
  });

  it("allows an unchanged version for a no-op and maps stale authorization versions", async () => {
    authorizedFetchMock.mockResolvedValueOnce(
      response({ athleteId, authorized: false, version: 4 }, 200, {
        ETag: '"4"',
      }),
    );
    await expect(
      setAthletePublicRosterAuthorization(championshipId, athleteId, 4, {
        authorized: false,
      }),
    ).resolves.toMatchObject({ authorized: false, version: 4 });
    authorizedFetchMock.mockResolvedValueOnce(
      response({ code: "ATHLETE_VERSION_STALE" }, 412),
    );
    await expect(
      setAthletePublicRosterAuthorization(championshipId, athleteId, 4, {
        authorized: true,
        attestsAdultEligibility: true,
        attestsAuthorizationObtained: true,
        justification: "Autorização confirmada",
      }),
    ).rejects.toMatchObject({ kind: "stale-version" });
    expect(authorizedFetchMock).toHaveBeenCalledTimes(2);
  });
});
