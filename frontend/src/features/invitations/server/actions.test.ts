import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  acceptReceivedInvitation,
  declineReceivedInvitation,
} from "@/features/invitations/server/api";
import { acceptInvitationAction, declineInvitationAction } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
}));
vi.mock("@/features/invitations/server/api", () => ({
  acceptReceivedInvitation: vi.fn(),
  declineReceivedInvitation: vi.fn(),
}));

const acceptMock = vi.mocked(acceptReceivedInvitation);
const declineMock = vi.mocked(declineReceivedInvitation);
const invitationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const championshipId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("recipient invitation server actions", () => {
  beforeEach(() => {
    acceptMock.mockReset();
    declineMock.mockReset();
  });

  it("accepts through the authenticated API client and returns the detail route id", async () => {
    acceptMock.mockResolvedValue({
      invitationId,
      championshipId,
      status: "ACCEPTED",
    });

    await expect(acceptInvitationAction(invitationId)).resolves.toEqual({
      kind: "accepted",
      championshipId,
    });
    expect(acceptMock).toHaveBeenCalledOnce();
    expect(acceptMock).toHaveBeenCalledWith(invitationId);
  });

  it("maps an incompatible backend invitation state to a recoverable conflict", async () => {
    acceptMock.mockRejectedValue(new ChampionshipApiError("conflict"));

    await expect(acceptInvitationAction(invitationId)).resolves.toEqual({
      kind: "conflict",
    });
  });

  it("rejects invalid identifiers without making backend requests", async () => {
    await expect(acceptInvitationAction("bad-id")).resolves.toEqual({
      kind: "not-found",
    });
    await expect(declineInvitationAction("bad-id")).resolves.toEqual({
      kind: "not-found",
    });
    expect(acceptMock).not.toHaveBeenCalled();
    expect(declineMock).not.toHaveBeenCalled();
  });

  it("revalidates invitation and dashboard routes after a successful decline", async () => {
    const { revalidatePath } = await import("next/cache");
    declineMock.mockResolvedValue(undefined);

    await expect(declineInvitationAction(invitationId)).resolves.toEqual({
      kind: "declined",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePath).toHaveBeenCalledWith(`/invitations/${invitationId}`);
  });
});
