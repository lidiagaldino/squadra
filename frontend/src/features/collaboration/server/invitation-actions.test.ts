import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  cancelChampionshipInvitation,
  fetchChampionshipMember,
  inviteChampionshipCollaborator,
  removeChampionshipMember,
} from "@/features/collaboration/server/api";
import {
  inviteOrganizerAction,
  manageSentInvitationAction,
  removeCollaboratorAction,
} from "./invitation-actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
}));
vi.mock("@/features/collaboration/server/api", () => ({
  cancelChampionshipInvitation: vi.fn(),
  fetchChampionshipMember: vi.fn(),
  inviteChampionshipCollaborator: vi.fn(),
  removeChampionshipMember: vi.fn(),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const memberId = "22222222-2222-4222-8222-222222222222";
const invitationId = "33333333-3333-4333-8333-333333333333";
const inviteMock = vi.mocked(inviteChampionshipCollaborator);
const cancelMock = vi.mocked(cancelChampionshipInvitation);
const memberMock = vi.mocked(fetchChampionshipMember);
const removeMock = vi.mocked(removeChampionshipMember);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const member = {
  userId: memberId,
  role: "COLLABORATOR" as const,
  permissions: ["EDIT_CHAMPIONSHIP"] as ["EDIT_CHAMPIONSHIP"],
  effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"] as [
    "READ_CHAMPIONSHIP",
    "EDIT_CHAMPIONSHIP",
  ],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 4,
};

describe("organizer collaboration server actions", () => {
  beforeEach(() => {
    inviteMock.mockReset();
    cancelMock.mockReset();
    memberMock.mockReset();
    removeMock.mockReset();
  });

  it("rejects malformed account identifiers without calling Quarkus", async () => {
    const state = await inviteOrganizerAction(
      championshipId,
      { kind: "idle" },
      form({ recipientUserId: "not-a-uuid" }),
    );

    expect(state).toMatchObject({
      kind: "invalid",
      recipientUserId: "not-a-uuid",
    });
    expect(inviteMock).not.toHaveBeenCalled();
  });

  it("creates invitations server-side and gives a sanitized duplicate response", async () => {
    inviteMock
      .mockResolvedValueOnce({
        id: invitationId,
        championshipId,
        recipientUserId: memberId,
        status: "PENDING",
        createdAt: "2026-12-01T12:00:00Z",
        expiresAt: "2026-12-08T12:00:00Z",
      })
      .mockRejectedValueOnce(new ChampionshipApiError("conflict"));
    const first = await inviteOrganizerAction(
      championshipId,
      { kind: "idle" },
      form({ recipientUserId: memberId }),
    );
    expect(first).toMatchObject({
      kind: "created",
      recipientUserId: memberId,
    });

    const duplicate = await inviteOrganizerAction(
      championshipId,
      { kind: "idle" },
      form({ recipientUserId: memberId }),
    );
    expect(duplicate).toMatchObject({
      kind: "error",
      recipientUserId: memberId,
    });
    expect(JSON.stringify(duplicate)).not.toContain("conflict");
    expect(inviteMock).toHaveBeenCalledTimes(2);
  });

  it("cancels and reissues invitations once per explicit operation", async () => {
    const cancelled = await manageSentInvitationAction(
      championshipId,
      invitationId,
      { kind: "idle" },
      form({ operation: "cancel" }),
    );
    const reissued = await manageSentInvitationAction(
      championshipId,
      invitationId,
      { kind: "idle" },
      form({ operation: "reissue", recipientUserId: memberId }),
    );

    expect(cancelled.kind).toBe("cancelled");
    expect(reissued.kind).toBe("reissued");
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(inviteMock).toHaveBeenCalledTimes(1);
  });

  it("requires a justification and preserves it when a removal version is stale", async () => {
    removeMock.mockRejectedValue(new ChampionshipApiError("stale-version"));
    memberMock.mockResolvedValue({ member, etag: '"4"' });
    const justification = "Manter o motivo após conferir a atualização";
    const state = await removeCollaboratorAction(
      championshipId,
      memberId,
      { kind: "idle" },
      form({ version: "3", justification }),
    );

    expect(state).toMatchObject({
      kind: "conflict",
      justification,
      currentMember: member,
    });
    expect(removeMock).toHaveBeenCalledWith(
      championshipId,
      memberId,
      3,
      justification,
    );
    expect(memberMock).toHaveBeenCalledWith(championshipId, memberId);
  });

  it("keeps the removal confirmation open until the organizer explicitly finishes", async () => {
    removeMock.mockResolvedValue(undefined);
    const { revalidatePath } = await import("next/cache");
    vi.mocked(revalidatePath).mockClear();

    const state = await removeCollaboratorAction(
      championshipId,
      memberId,
      { kind: "idle" },
      form({ version: "4", justification: "Encerramento da colaboração" }),
    );

    expect(state).toMatchObject({ kind: "removed" });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(removeMock).toHaveBeenCalledOnce();
  });

  it("rejects blank and overlong removal justification before the API call", async () => {
    const blank = await removeCollaboratorAction(
      championshipId,
      memberId,
      { kind: "idle" },
      form({ version: "0", justification: "  " }),
    );
    const overlong = await removeCollaboratorAction(
      championshipId,
      memberId,
      { kind: "idle" },
      form({ version: "0", justification: "x".repeat(501) }),
    );

    expect(blank.kind).toBe("invalid");
    expect(overlong.kind).toBe("invalid");
    expect(removeMock).not.toHaveBeenCalled();
  });
});
