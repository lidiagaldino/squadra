import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  createChampionshipTeam,
  fetchChampionshipTeam,
  removeChampionshipTeam,
  updateChampionshipTeam,
} from "@/features/teams/server/api";
import type { ChampionshipTeam } from "@/features/teams/types";
import {
  createTeamAction,
  removeTeamAction,
  updateTeamAction,
} from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/championships/server/api", () => ({
  ChampionshipApiError: class ChampionshipApiError extends Error {
    constructor(
      readonly kind: string,
      readonly code?: string,
    ) {
      super(kind);
    }
  },
}));
vi.mock("@/features/teams/server/api", () => ({
  createChampionshipTeam: vi.fn(),
  fetchChampionshipTeam: vi.fn(),
  removeChampionshipTeam: vi.fn(),
  updateChampionshipTeam: vi.fn(),
}));

const championshipId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const teamId = "33333333-3333-4333-8333-333333333333";
const team: ChampionshipTeam = {
  id: teamId,
  championshipId,
  categoryId,
  name: "Águias FC",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 4,
};
const createMock = vi.mocked(createChampionshipTeam);
const fetchMock = vi.mocked(fetchChampionshipTeam);
const removeMock = vi.mocked(removeChampionshipTeam);
const updateMock = vi.mocked(updateChampionshipTeam);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("team server actions", () => {
  beforeEach(() => {
    createMock.mockReset();
    fetchMock.mockReset();
    removeMock.mockReset();
    updateMock.mockReset();
  });

  it("validates name, category and justification before create", async () => {
    const result = await createTeamAction(
      championshipId,
      { kind: "idle" },
      form({ name: "A", categoryId, justification: " " }),
    );
    expect(result.kind).toBe("invalid");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("creates a team and preserves values for duplicate-name conflicts", async () => {
    createMock.mockRejectedValue(
      new ChampionshipApiError("conflict", "TEAM_NAME_ALREADY_EXISTS"),
    );
    const result = await createTeamAction(
      championshipId,
      { kind: "idle" },
      form({ name: "Águias FC", categoryId, justification: " Repetição " }),
    );
    expect(result).toMatchObject({
      kind: "error",
      message: "Já existe uma equipe com esse nome nesta categoria.",
      values: { name: "Águias FC", categoryId, justification: " Repetição " },
    });
    createMock.mockResolvedValue({ team, etag: '"4"' });
    await expect(
      createTeamAction(
        championshipId,
        { kind: "idle" },
        form({ name: "Águias FC", categoryId, justification: "Novo cadastro" }),
      ),
    ).resolves.toMatchObject({ kind: "created", team });
    const { revalidatePath } = await import("next/cache");
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/teams`,
    );
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/categories`,
    );
  });

  it("allows no-op without a reason and uses the committed response version", async () => {
    const { revalidatePath } = await import("next/cache");
    vi.mocked(revalidatePath).mockClear();
    updateMock.mockResolvedValue({
      team: { ...team, version: 5 },
      etag: '"5"',
    });
    const noOp = await updateTeamAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        version: "4",
        originalName: " Águias   FC ",
        name: "Águias FC",
        justification: "",
      }),
    );
    expect(noOp).toMatchObject({ kind: "saved", team: { version: 5 } });
    expect(updateMock).toHaveBeenCalledWith(
      championshipId,
      categoryId,
      teamId,
      4,
      "Águias FC",
      "",
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("recovers a stale update with current data and preserves submitted values", async () => {
    updateMock.mockRejectedValue(new ChampionshipApiError("stale-version"));
    fetchMock.mockResolvedValue({
      team: { ...team, name: "Águias atuais", version: 6 },
      etag: '"6"',
    });
    const result = await updateTeamAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        version: "4",
        originalName: "Águias FC",
        name: "Águias editadas",
        categoryId,
        justification: "Corrigir nome",
      }),
    );
    expect(result).toMatchObject({
      kind: "conflict",
      currentTeam: { name: "Águias atuais", version: 6 },
      values: { name: "Águias editadas", justification: "Corrigir nome" },
    });
    expect(fetchMock).toHaveBeenCalledWith(championshipId, categoryId, teamId);
  });

  it("requires removal justification and does not repeat a stale mutation", async () => {
    const invalid = await removeTeamAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({ version: "4", justification: " " }),
    );
    expect(invalid.kind).toBe("invalid");
    removeMock.mockRejectedValueOnce(new ChampionshipApiError("stale-version"));
    fetchMock.mockResolvedValue({ team: { ...team, version: 5 }, etag: '"5"' });
    const conflict = await removeTeamAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        version: "4",
        name: team.name,
        categoryId,
        justification: "Remover registro",
      }),
    );
    expect(conflict).toMatchObject({
      kind: "conflict",
      currentTeam: { version: 5 },
      values: { justification: "Remover registro" },
    });
    expect(removeMock).toHaveBeenCalledOnce();
  });

  it("returns a removal success without refreshing away the accessible feedback", async () => {
    const { revalidatePath } = await import("next/cache");
    vi.mocked(revalidatePath).mockClear();
    removeMock.mockResolvedValue(undefined);
    await expect(
      removeTeamAction(
        championshipId,
        categoryId,
        teamId,
        { kind: "idle" },
        form({ version: "4", justification: "Remover equipe" }),
      ),
    ).resolves.toMatchObject({
      kind: "removed",
      message: "Equipe removida permanentemente.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
