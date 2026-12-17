import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/api/championships";
import {
  fetchChampionshipMember,
  replaceChampionshipMemberPermissions,
} from "@/lib/api/members";
import {
  refreshCollaboratorPermissionsAction,
  updateCollaboratorPermissionsAction,
} from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/api/championships", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  },
}));
vi.mock("@/lib/api/members", () => ({
  fetchChampionshipMember: vi.fn(),
  replaceChampionshipMemberPermissions: vi.fn(),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const memberId = "22222222-2222-4222-8222-222222222222";
const fetchMemberMock = vi.mocked(fetchChampionshipMember);
const replacePermissionsMock = vi.mocked(replaceChampionshipMemberPermissions);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const member = {
  userId: memberId,
  role: "COLLABORATOR" as const,
  permissions: [] as [],
  effectivePermissions: ["READ_CHAMPIONSHIP"] as ["READ_CHAMPIONSHIP"],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 5,
};

describe("collaborator permission server action", () => {
  beforeEach(() => {
    fetchMemberMock.mockReset();
    replacePermissionsMock.mockReset();
  });

  it("validates justification before requesting the API", async () => {
    const state = await updateCollaboratorPermissionsAction(
      championshipId,
      memberId,
      { kind: "idle", version: 0 },
      form({ version: "0", editChampionship: "on", justification: " " }),
    );

    expect(state).toMatchObject({ kind: "invalid", version: 0 });
    expect(replacePermissionsMock).not.toHaveBeenCalled();
  });

  it("recovers a stale version by returning current data while preserving entered values", async () => {
    const justification = "Verificar se a edição ainda é necessária";
    replacePermissionsMock.mockRejectedValue(
      new ChampionshipApiError("stale-version"),
    );
    fetchMemberMock.mockResolvedValue({ member, etag: '"5"' });

    const state = await updateCollaboratorPermissionsAction(
      championshipId,
      memberId,
      { kind: "idle", version: 4 },
      form({ version: "4", editChampionship: "on", justification }),
    );

    expect(state).toMatchObject({
      kind: "conflict",
      version: 4,
      currentMember: member,
      values: { editChampionship: true, justification },
    });
    expect(fetchMemberMock).toHaveBeenCalledWith(championshipId, memberId);
  });

  it("grants championship editing and revalidates every affected server route", async () => {
    const editableMember = {
      ...member,
      permissions: ["EDIT_CHAMPIONSHIP"] as ["EDIT_CHAMPIONSHIP"],
      effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"] as [
        "READ_CHAMPIONSHIP",
        "EDIT_CHAMPIONSHIP",
      ],
      version: 6,
    };
    replacePermissionsMock.mockResolvedValue({
      member: editableMember,
      etag: '"6"',
    });
    const { revalidatePath } = await import("next/cache");
    vi.mocked(revalidatePath).mockClear();

    const state = await updateCollaboratorPermissionsAction(
      championshipId,
      memberId,
      { kind: "idle", version: 5 },
      form({
        version: "5",
        editChampionship: "on",
        justification: "Apoio na atualização dos dados",
      }),
    );

    expect(state).toMatchObject({
      kind: "saved",
      version: 6,
      member: editableMember,
    });
    expect(replacePermissionsMock).toHaveBeenCalledWith(
      championshipId,
      memberId,
      5,
      ["EDIT_CHAMPIONSHIP"],
      "Apoio na atualização dos dados",
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}`,
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/edit`,
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/collaborators`,
    );
  });

  it("revokes editing by sending an empty permission set", async () => {
    replacePermissionsMock.mockResolvedValue({ member, etag: '"5"' });

    const state = await updateCollaboratorPermissionsAction(
      championshipId,
      memberId,
      { kind: "idle", version: 4 },
      form({
        version: "4",
        justification: "Retorno ao acesso de leitura",
      }),
    );

    expect(state.kind).toBe("saved");
    expect(replacePermissionsMock).toHaveBeenCalledWith(
      championshipId,
      memberId,
      4,
      [],
      "Retorno ao acesso de leitura",
    );
  });

  it("sanitizes denied updates and preserves a null stale lookup", async () => {
    replacePermissionsMock.mockRejectedValueOnce(
      new ChampionshipApiError("forbidden"),
    );
    const denied = await updateCollaboratorPermissionsAction(
      championshipId,
      memberId,
      { kind: "idle", version: 5 },
      form({ version: "5", justification: "Permissão solicitada" }),
    );
    expect(denied).toMatchObject({
      kind: "error",
      message: "Somente a proprietária pode alterar permissões.",
    });

    replacePermissionsMock.mockRejectedValueOnce(
      new ChampionshipApiError("stale-version"),
    );
    fetchMemberMock.mockRejectedValueOnce(new Error("read unavailable"));
    const stale = await updateCollaboratorPermissionsAction(
      championshipId,
      memberId,
      { kind: "idle", version: 4 },
      form({ version: "4", justification: "Conferir versão atual" }),
    );
    expect(stale).toMatchObject({ kind: "conflict", currentMember: null });
  });

  it("refreshes current member state only for valid scoped identifiers", async () => {
    fetchMemberMock.mockResolvedValue({ member, etag: '"5"' });

    await expect(
      refreshCollaboratorPermissionsAction(championshipId, memberId),
    ).resolves.toEqual(member);
    await expect(
      refreshCollaboratorPermissionsAction("bad-id", memberId),
    ).resolves.toBeNull();

    fetchMemberMock.mockRejectedValueOnce(new Error("unavailable"));
    await expect(
      refreshCollaboratorPermissionsAction(championshipId, memberId),
    ).resolves.toBeNull();
  });
});
