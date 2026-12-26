import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import {
  addExistingAthleteToRoster,
  createAndAddAthleteToRoster,
  fetchAllChampionshipRosterCount,
  fetchChampionshipRosterPage,
  fetchRosterMembership,
  PotentialRosterDuplicateError,
  removeRosterMembership,
  transferRosterMembership,
  updateRosterMembership,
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

const requestMock = vi.mocked(quarkusFetch);
const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const athleteId = "44444444-4444-4444-8444-444444444444";
const membershipId = "55555555-5555-4555-8555-555555555555";
const membership = {
  membershipId,
  championshipId,
  categoryId,
  teamId,
  athleteId,
  fullName: "Ágata Lima",
  shirtNumber: 0,
  associatedAt: "2026-12-01T12:00:00Z",
  removedAt: null,
  version: 3,
};
const mutationMembership = {
  membershipId,
  championshipId,
  categoryId,
  teamId,
  athleteId,
  shirtNumber: 0,
  associatedAt: "2026-12-01T12:00:00Z",
  removedAt: null,
  version: 3,
};

function response(payload: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(payload), { status, headers });
}

describe("server-only championship roster API", () => {
  beforeEach(() => requestMock.mockReset());

  it("uses bounded cursor pagination and preserves literal search text", async () => {
    requestMock.mockResolvedValue(
      response({ items: [membership], nextCursor: "next" }),
    );
    const page = await fetchChampionshipRosterPage(
      championshipId,
      categoryId,
      teamId,
      {
        query: "A_% 😀",
        cursor: "opaque",
      },
    );
    expect(page.items[0]?.shirtNumber).toBe(0);
    const [path] = requestMock.mock.calls[0] as [string];
    const params = new URLSearchParams(path.split("?")[1]);
    expect(params.get("q")).toBe("A_% 😀");
    expect(params.get("cursor")).toBe("opaque");
    expect(params.get("limit")).toBe("20");
  });

  it("rejects malformed identifiers, cursors, page sizes and queries before I/O", async () => {
    await expect(
      fetchChampionshipRosterPage("bad", categoryId, teamId),
    ).rejects.toMatchObject({ kind: "not-found" });
    await expect(
      fetchChampionshipRosterPage(championshipId, categoryId, teamId, {
        limit: 101,
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipRosterPage(championshipId, categoryId, teamId, {
        cursor: "x".repeat(2049),
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
    await expect(
      fetchChampionshipRosterPage(championshipId, categoryId, teamId, {
        query: "😀".repeat(101),
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
    expect(requestMock).not.toHaveBeenCalled();
  });

  it("requires a matching ETag when reading a membership", async () => {
    requestMock.mockResolvedValueOnce(
      response(membership, 200, { ETag: '"3"' }),
    );
    await expect(
      fetchRosterMembership(championshipId, categoryId, teamId, membershipId),
    ).resolves.toMatchObject({ membership, etag: '"3"' });
    requestMock.mockResolvedValueOnce(
      response(membership, 200, { ETag: '"2"' }),
    );
    await expect(
      fetchRosterMembership(championshipId, categoryId, teamId, membershipId),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("rejects malformed JSON and invalid roster page entries", async () => {
    requestMock.mockResolvedValueOnce(
      new Response("not-json", { status: 200 }),
    );
    await expect(
      fetchChampionshipRosterPage(championshipId, categoryId, teamId),
    ).rejects.toMatchObject({ kind: "unavailable" });

    requestMock.mockResolvedValueOnce(
      response({
        items: [{ ...membership, shirtNumber: 100 }],
        nextCursor: null,
      }),
    );
    await expect(
      fetchChampionshipRosterPage(championshipId, categoryId, teamId),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("accepts mutation DTOs that do not include the athlete name", async () => {
    requestMock.mockResolvedValue(
      response(mutationMembership, 201, { ETag: '"3"' }),
    );
    await expect(
      addExistingAthleteToRoster(championshipId, categoryId, teamId, {
        athleteId,
        shirtNumber: 0,
        justification: "Associar atleta",
      }),
    ).resolves.toMatchObject({
      membership: { athleteId, version: 3 },
    });
  });

  it("counts active roster pages completely without asking for an unbounded result", async () => {
    requestMock
      .mockResolvedValueOnce(
        response({ items: [membership, membership], nextCursor: "next" }),
      )
      .mockResolvedValueOnce(
        response({ items: [membership], nextCursor: null }),
      );
    await expect(
      fetchAllChampionshipRosterCount(championshipId, categoryId, teamId),
    ).resolves.toBe(3);
    expect(requestMock).toHaveBeenCalledTimes(2);
    expect(requestMock.mock.calls[0]?.[0]).toContain("limit=100");
    expect(requestMock.mock.calls[1]?.[0]).toContain("cursor=next");
  });

  it("accepts the backend roster cursor length on later pages", async () => {
    const backendCursor = "x".repeat(300);
    requestMock
      .mockResolvedValueOnce(
        response({ items: [membership], nextCursor: backendCursor }),
      )
      .mockResolvedValueOnce(response({ items: [], nextCursor: null }));

    await expect(
      fetchAllChampionshipRosterCount(championshipId, categoryId, teamId),
    ).resolves.toBe(1);

    const [nextPagePath] = requestMock.mock.calls[1] as [string];
    expect(new URLSearchParams(nextPagePath.split("?")[1]).get("cursor")).toBe(
      backendCursor,
    );
  });

  it("stops safely when the roster API repeats a pagination cursor", async () => {
    requestMock
      .mockResolvedValueOnce(
        response({ items: [membership], nextCursor: "repeat" }),
      )
      .mockResolvedValueOnce(
        response({ items: [membership], nextCursor: "repeat" }),
      );
    await expect(
      fetchAllChampionshipRosterCount(championshipId, categoryId, teamId),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("removes an active membership using its version and accepts the mutation DTO", async () => {
    requestMock.mockResolvedValue(
      response(
        {
          ...mutationMembership,
          removedAt: "2026-12-02T12:00:00Z",
          version: 4,
        },
        200,
        { ETag: '"4"' },
      ),
    );
    await expect(
      removeRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
        3,
        "Saída da equipe",
      ),
    ).resolves.toMatchObject({
      membership: { removedAt: "2026-12-02T12:00:00Z", version: 4 },
    });
    expect(requestMock.mock.calls[0]?.[0]).toContain("/removal");
    expect(requestMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "If-Match": '"3"',
    });
  });

  it("creates existing-registrant associations with nullable shirt number and justification", async () => {
    requestMock.mockResolvedValue(
      response(mutationMembership, 201, { ETag: '"3"' }),
    );
    await addExistingAthleteToRoster(championshipId, categoryId, teamId, {
      athleteId,
      shirtNumber: null,
      justification: "Associação manual",
    });
    expect(requestMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({
        athleteId,
        shirtNumber: null,
        justification: "Associação manual",
      }),
    });
  });

  it("parses only the approved duplicate code and candidate shape", async () => {
    requestMock.mockResolvedValue(
      response(
        {
          code: "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION",
          candidates: [
            { id: athleteId, fullName: "Ágata Lima", currentAssociations: [] },
          ],
        },
        409,
      ),
    );
    await expect(
      createAndAddAthleteToRoster(championshipId, categoryId, teamId, {
        fullName: "Ágata Lima",
        shirtNumber: 0,
        confirmEquivalentName: false,
        justification: "Cadastro no elenco",
      }),
    ).rejects.toBeInstanceOf(PotentialRosterDuplicateError);
    expect(requestMock.mock.calls[0]?.[0]).toContain("/roster/athletes");
    expect(requestMock.mock.calls[0]?.[1]?.body).toContain('"shirtNumber":0');
    requestMock.mockResolvedValue(
      response({ code: "UNRELATED_CONFLICT" }, 409),
    );
    await expect(
      addExistingAthleteToRoster(championshipId, categoryId, teamId, {
        athleteId,
        shirtNumber: null,
        justification: "Associação manual",
      }),
    ).rejects.toMatchObject({ kind: "conflict", code: undefined });
  });

  it("rejects malformed duplicate candidate responses without exposing partial data", async () => {
    requestMock.mockResolvedValue(
      response(
        {
          code: "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION",
          candidates: [{ id: "invalid-id", fullName: "Ágata Lima" }],
        },
        409,
      ),
    );
    await expect(
      createAndAddAthleteToRoster(championshipId, categoryId, teamId, {
        fullName: "Ágata Lima",
        shirtNumber: null,
        confirmEquivalentName: false,
        justification: "Cadastro no elenco",
      }),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("uses If-Match for shirt updates and returns only the committed version", async () => {
    requestMock.mockResolvedValue(
      response({ ...membership, version: 4, shirtNumber: null }, 200, {
        ETag: '"4"',
      }),
    );
    const result = await updateRosterMembership(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      3,
      null,
      "Retirar número",
    );
    expect(result.membership.version).toBe(4);
    expect(requestMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "If-Match": '"3"',
    });
  });

  it("rejects invalid update versions and responses older than the requested version", async () => {
    await expect(
      updateRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
        -1,
        4,
        "Atualizar camisa",
      ),
    ).rejects.toMatchObject({ kind: "invalid" });
    expect(requestMock).not.toHaveBeenCalled();

    requestMock.mockResolvedValue(
      response({ ...membership, version: 2 }, 200, { ETag: '"2"' }),
    );
    await expect(
      updateRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
        3,
        4,
        "Atualizar camisa",
      ),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("transfers atomically through the dedicated endpoint with a precondition", async () => {
    requestMock.mockResolvedValue(
      response(
        {
          ...mutationMembership,
          teamId: "66666666-6666-4666-8666-666666666666",
          version: 0,
        },
        201,
        { ETag: '"0"' },
      ),
    );
    await transferRosterMembership(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      3,
      {
        targetTeamId: "66666666-6666-4666-8666-666666666666",
        shirtNumber: 99,
        justification: "Mudança de equipe",
      },
    );
    expect(requestMock.mock.calls[0]?.[0]).toContain("/transfer");
    expect(requestMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "If-Match": '"3"',
    });
  });

  it("maps stale versions and does not treat them as business conflicts", async () => {
    requestMock.mockResolvedValue(
      response({ code: "ROSTER_MEMBERSHIP_VERSION_STALE" }, 412),
    );
    await expect(
      updateRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
        3,
        5,
        "Atualizar camisa",
      ),
    ).rejects.toMatchObject({
      kind: "stale-version",
      code: "ROSTER_MEMBERSHIP_VERSION_STALE",
    } satisfies Partial<ChampionshipApiError>);
  });
});
