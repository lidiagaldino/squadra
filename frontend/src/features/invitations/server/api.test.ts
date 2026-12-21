import { beforeEach, describe, expect, it, vi } from "vitest";
import { mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import {
  acceptReceivedInvitation,
  declineReceivedInvitation,
  fetchReceivedInvitationById,
  fetchReceivedInvitationPage,
} from "./api";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/quarkus-client", () => ({ quarkusFetch: vi.fn() }));
vi.mock("@/lib/http/api-error", () => ({
  ChampionshipApiError: class extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
  mapResponseError: vi.fn((status: number) => {
    const kind =
      status === 409
        ? "conflict"
        : status === 404
          ? "not-found"
          : "unavailable";
    return new (class extends Error {
      constructor(readonly kind: string) {
        super(kind);
      }
    })(kind);
  }),
}));

const authorizedFetchMock = vi.mocked(quarkusFetch);
const invitationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const championshipId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const invitation = {
  id: invitationId,
  championshipId,
  championshipName: "Copa da Cidade",
  status: "PENDING",
  createdAt: "2026-12-16T12:00:00Z",
  expiresAt: "2026-12-23T12:00:00Z",
};

describe("server-side received invitation API client", () => {
  beforeEach(() => authorizedFetchMock.mockReset());

  it("loads a recipient-scoped cursor page without requesting an identity filter", async () => {
    authorizedFetchMock.mockResolvedValue(
      new Response(JSON.stringify({ items: [invitation], nextCursor: null }), {
        status: 200,
      }),
    );

    const page = await fetchReceivedInvitationPage("opaque-cursor", 30);

    expect(page.items).toEqual([invitation]);
    expect(authorizedFetchMock).toHaveBeenCalledWith(
      "/api/v1/me/invitations?limit=30&cursor=opaque-cursor",
    );
  });

  it("rejects invalid page inputs and malformed API payloads", async () => {
    await expect(
      fetchReceivedInvitationPage(undefined, 101),
    ).rejects.toMatchObject({
      kind: "invalid",
    });
    expect(authorizedFetchMock).not.toHaveBeenCalled();

    authorizedFetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ items: [{ ...invitation, status: "OWNER" }] }),
        {
          status: 200,
        },
      ),
    );
    await expect(fetchReceivedInvitationPage()).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("finds an invitation through the approved paginated list contract", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [], nextCursor: "next-page-cursor" }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [invitation], nextCursor: null }),
          {
            status: 200,
          },
        ),
      );

    await expect(fetchReceivedInvitationById(invitationId)).resolves.toEqual(
      invitation,
    );
    expect(authorizedFetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/me/invitations?limit=100",
    );
    expect(authorizedFetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/v1/me/invitations?limit=100&cursor=next-page-cursor",
    );
  });

  it("posts acceptance server-side and uses the approved response contract", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [invitation], nextCursor: null }),
          {
            status: 200,
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: invitationId, status: "ACCEPTED" }), {
          status: 200,
        }),
      );

    await expect(acceptReceivedInvitation(invitationId)).resolves.toEqual({
      invitationId,
      championshipId,
      status: "ACCEPTED",
    });
    expect(authorizedFetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/me/invitations?limit=100",
    );
    expect(authorizedFetchMock).toHaveBeenNthCalledWith(
      2,
      `/api/v1/me/invitations/${invitationId}/accept`,
      { method: "POST" },
    );
  });

  it("posts rejection once and maps stale invitation state to a conflict", async () => {
    authorizedFetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [invitation], nextCursor: null }),
          {
            status: 200,
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response("private problem detail", { status: 409 }),
      );

    await expect(
      declineReceivedInvitation(invitationId),
    ).resolves.toBeUndefined();
    expect(authorizedFetchMock).toHaveBeenNthCalledWith(
      1,
      `/api/v1/me/invitations/${invitationId}/decline`,
      { method: "POST" },
    );
    await expect(acceptReceivedInvitation(invitationId)).rejects.toMatchObject({
      kind: "conflict",
    });
    expect(mapResponseError).toHaveBeenCalledWith(409);
    expect(authorizedFetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not request details for malformed invitation identifiers", async () => {
    await expect(fetchReceivedInvitationById("not-an-id")).resolves.toBeNull();
    await expect(acceptReceivedInvitation("not-an-id")).rejects.toMatchObject({
      kind: "not-found",
    });
    expect(authorizedFetchMock).not.toHaveBeenCalled();
  });
});
