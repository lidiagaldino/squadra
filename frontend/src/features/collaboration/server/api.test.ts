import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import {
  cancelChampionshipInvitation,
  fetchChampionshipMember,
  fetchChampionshipMemberPage,
  fetchMyChampionshipMembership,
  fetchSentChampionshipInvitationPage,
  inviteChampionshipCollaborator,
  removeChampionshipMember,
  replaceChampionshipMemberPermissions,
} from "./api";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/quarkus-client", () => ({ quarkusFetch: vi.fn() }));
vi.mock("@/lib/http/api-error", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  mapResponseError: vi.fn((status: number) => {
    if (status === 412) return new ChampionshipApiError("stale-version");
    return new ChampionshipApiError("unavailable");
  }),
}));

const authorizedFetchMock = vi.mocked(quarkusFetch);
const championshipId = "11111111-1111-4111-8111-111111111111";
const memberId = "22222222-2222-4222-8222-222222222222";
const invitationId = "33333333-3333-4333-8333-333333333333";

const member = {
  userId: memberId,
  role: "COLLABORATOR",
  permissions: [],
  effectivePermissions: ["READ_CHAMPIONSHIP"],
  createdAt: "2026-11-10T12:00:00Z",
  updatedAt: "2026-11-10T12:00:00Z",
  version: 0,
};

const invitation = {
  id: invitationId,
  championshipId,
  recipientUserId: memberId,
  status: "PENDING",
  createdAt: "2026-11-10T12:00:00Z",
  expiresAt: "2026-11-17T12:00:00Z",
};

function response(body: unknown, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), { status: 200, headers });
}

describe("server-only championship member API", () => {
  beforeEach(() => authorizedFetchMock.mockReset());

  it("loads a membership page with a bounded cursor query", async () => {
    authorizedFetchMock.mockResolvedValue(
      response({ items: [member], nextCursor: "opaque-cursor" }),
    );

    const result = await fetchChampionshipMemberPage(
      championshipId,
      "opaque-cursor",
      20,
    );

    expect(result.items).toEqual([member]);
    expect(authorizedFetchMock).toHaveBeenCalledWith(
      `/api/v1/championships/${championshipId}/members?limit=20&cursor=opaque-cursor`,
    );
  });

  it("rejects malformed page parameters before making a backend request", async () => {
    await expect(
      fetchChampionshipMemberPage(championshipId, "", 20),
    ).rejects.toMatchObject({
      kind: "invalid",
    });
    await expect(
      fetchChampionshipMemberPage(championshipId, null, 101),
    ).rejects.toMatchObject({
      kind: "invalid",
    });
    expect(authorizedFetchMock).not.toHaveBeenCalled();
  });

  it("checks membership ETags for owner and current-user reads", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(response(member, { ETag: '"0"' }))
      .mockResolvedValueOnce(response(member, { ETag: '"0"' }));

    expect((await fetchChampionshipMember(championshipId, memberId)).etag).toBe(
      '"0"',
    );
    expect(
      (await fetchMyChampionshipMembership(championshipId)).member,
    ).toEqual(member);
    expect(authorizedFetchMock.mock.calls[1]?.[0]).toBe(
      `/api/v1/championships/${championshipId}/members/me`,
    );
  });

  it("sends versioned permission changes and removal without exposing response tokens", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(
        response(
          { ...member, permissions: ["EDIT_CHAMPIONSHIP"], version: 1 },
          { ETag: '"1"' },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const updated = await replaceChampionshipMemberPermissions(
      championshipId,
      memberId,
      0,
      ["EDIT_CHAMPIONSHIP"],
      "Aprovada para editar",
    );
    await removeChampionshipMember(
      championshipId,
      memberId,
      1,
      "Colaboração encerrada",
    );

    expect(updated.member.version).toBe(1);
    expect(authorizedFetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PUT",
      headers: {
        "If-Match": '"0"',
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        permissions: ["EDIT_CHAMPIONSHIP"],
        justification: "Aprovada para editar",
      }),
    });
    expect(authorizedFetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      headers: { "If-Match": '"1"' },
    });
  });

  it("accepts category grants returned by the backend and sends them in full replacement", async () => {
    const categoryManager = {
      ...member,
      permissions: ["MANAGE_CATEGORIES"],
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_CATEGORIES"],
      version: 1,
    };
    authorizedFetchMock.mockResolvedValue(
      response(categoryManager, { ETag: '"1"' }),
    );
    const result = await replaceChampionshipMemberPermissions(
      championshipId,
      memberId,
      0,
      ["MANAGE_CATEGORIES", "MANAGE_TEAMS"],
      "Responsabilidade por categorias",
    );
    expect(result.member.permissions).toEqual(["MANAGE_CATEGORIES"]);
    expect(authorizedFetchMock.mock.calls[0]?.[1]).toMatchObject({
      body: JSON.stringify({
        permissions: ["MANAGE_CATEGORIES", "MANAGE_TEAMS"],
        justification: "Responsabilidade por categorias",
      }),
    });
  });

  it("accepts the I04 athlete grant from backend permission responses", async () => {
    const athleteManager = {
      ...member,
      permissions: ["MANAGE_ATHLETES"],
      effectivePermissions: ["READ_CHAMPIONSHIP", "MANAGE_ATHLETES"],
      version: 1,
    };
    authorizedFetchMock.mockResolvedValue(
      response(athleteManager, { ETag: '"1"' }),
    );

    const result = await replaceChampionshipMemberPermissions(
      championshipId,
      memberId,
      0,
      ["MANAGE_ATHLETES"],
      "Autorização para atletas",
    );

    expect(result.member.permissions).toEqual(["MANAGE_ATHLETES"]);
    expect(result.member.effectivePermissions).toEqual([
      "READ_CHAMPIONSHIP",
      "MANAGE_ATHLETES",
    ]);
  });

  it("creates and lists invitations and cancels through the approved contracts", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(response(invitation))
      .mockResolvedValueOnce(
        response({ items: [invitation], nextCursor: null }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    expect(
      await inviteChampionshipCollaborator(championshipId, memberId),
    ).toEqual(invitation);
    expect(
      await fetchSentChampionshipInvitationPage(championshipId),
    ).toMatchObject({ items: [invitation] });
    await cancelChampionshipInvitation(championshipId, invitationId);

    expect(authorizedFetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ recipientUserId: memberId }),
    });
    expect(authorizedFetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "DELETE",
    });
  });

  it("maps stale membership responses to the shared precondition error", async () => {
    authorizedFetchMock.mockResolvedValue(new Response(null, { status: 412 }));

    await expect(
      replaceChampionshipMemberPermissions(
        championshipId,
        memberId,
        0,
        [],
        "Revogação",
      ),
    ).rejects.toBeInstanceOf(ChampionshipApiError);
  });
});
