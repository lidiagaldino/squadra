import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  addExistingAthleteToRoster,
  createAndAddAthleteToRoster,
  fetchRosterMembership,
  PotentialRosterDuplicateError,
  removeRosterMembership,
  transferRosterMembership,
  updateRosterMembership,
} from "@/features/rosters/server/api";
import {
  addExistingRosterAthleteAction,
  createAndAddRosterAthleteAction,
  removeRosterMembershipAction,
  transferRosterMembershipAction,
  updateRosterMembershipAction,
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
vi.mock("@/features/rosters/server/api", () => ({
  addExistingAthleteToRoster: vi.fn(),
  createAndAddAthleteToRoster: vi.fn(),
  fetchRosterMembership: vi.fn(),
  PotentialRosterDuplicateError: class PotentialRosterDuplicateError extends Error {
    constructor(readonly candidates: unknown[]) {
      super("POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION");
    }
  },
  removeRosterMembership: vi.fn(),
  transferRosterMembership: vi.fn(),
  updateRosterMembership: vi.fn(),
}));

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

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("roster server actions", () => {
  beforeEach(() => {
    vi.mocked(addExistingAthleteToRoster).mockReset();
    vi.mocked(createAndAddAthleteToRoster).mockReset();
    vi.mocked(fetchRosterMembership).mockReset();
    vi.mocked(removeRosterMembership).mockReset();
    vi.mocked(transferRosterMembership).mockReset();
    vi.mocked(updateRosterMembership).mockReset();
  });

  it("validates justification and shirt number including a valid zero", async () => {
    const missingReason = await addExistingRosterAthleteAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({ athleteId, shirtNumber: "0", justification: " " }),
    );
    expect(missingReason).toMatchObject({
      kind: "invalid",
      values: { shirtNumber: "0" },
    });
    vi.mocked(addExistingAthleteToRoster).mockResolvedValue({
      membership,
      etag: '"3"',
    });
    await expect(
      addExistingRosterAthleteAction(
        championshipId,
        categoryId,
        teamId,
        { kind: "idle" },
        form({
          athleteId,
          shirtNumber: "0",
          justification: "Entrou no elenco",
        }),
      ),
    ).resolves.toMatchObject({ kind: "saved", membership });
    expect(addExistingAthleteToRoster).toHaveBeenCalledWith(
      championshipId,
      categoryId,
      teamId,
      { athleteId, shirtNumber: 0, justification: "Entrou no elenco" },
    );
  });

  it("rejects malformed identifiers, invalid names and shirt numbers before mutation", async () => {
    const invalidAthleteId = await addExistingRosterAthleteAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        athleteId: "not-a-uuid",
        shirtNumber: "",
        justification: "Associar atleta",
      }),
    );
    expect(invalidAthleteId).toMatchObject({
      kind: "invalid",
      message: "Selecione uma atleta válida.",
    });

    const invalidName = await createAndAddRosterAthleteAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        fullName: "A".repeat(121),
        shirtNumber: "100",
        justification: "Cadastro manual",
      }),
    );
    expect(invalidName).toMatchObject({
      kind: "invalid",
      message: expect.stringContaining("2 a 120 caracteres"),
    });
    expect(addExistingAthleteToRoster).not.toHaveBeenCalled();
    expect(createAndAddAthleteToRoster).not.toHaveBeenCalled();
  });

  it("surfaces duplicate candidates and sends explicit homonym confirmation", async () => {
    const candidates = [
      { id: athleteId, fullName: "Ágata Lima", currentAssociations: [] },
    ];
    vi.mocked(createAndAddAthleteToRoster).mockRejectedValueOnce(
      new PotentialRosterDuplicateError(candidates),
    );
    const duplicate = await createAndAddRosterAthleteAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        fullName: "Ágata Lima",
        shirtNumber: "",
        justification: "Cadastro manual",
      }),
    );
    expect(duplicate).toMatchObject({ kind: "duplicate", candidates });
    vi.mocked(createAndAddAthleteToRoster).mockResolvedValue({
      membership,
      etag: '"3"',
    });
    await createAndAddRosterAthleteAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        fullName: "Ágata Lima",
        shirtNumber: "0",
        justification: "Homônima confirmada",
        confirmEquivalentName: "true",
      }),
    );
    expect(createAndAddAthleteToRoster).toHaveBeenCalledWith(
      championshipId,
      categoryId,
      teamId,
      {
        fullName: "Ágata Lima",
        shirtNumber: 0,
        confirmEquivalentName: true,
        justification: "Homônima confirmada",
      },
    );
  });

  it("allows shirt no-op without audit justification but requires a reason for an effective change", async () => {
    vi.mocked(updateRosterMembership).mockResolvedValue({
      membership,
      etag: '"3"',
    });
    await expect(
      updateRosterMembershipAction(
        championshipId,
        categoryId,
        teamId,
        membershipId,
        { kind: "idle" },
        form({
          version: "3",
          originalShirtNumber: "0",
          shirtNumber: "0",
          justification: "",
        }),
      ),
    ).resolves.toMatchObject({ kind: "saved" });
    expect(updateRosterMembership).toHaveBeenCalledWith(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      3,
      0,
      "",
    );
    const missingReason = await updateRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({
        version: "3",
        originalShirtNumber: "0",
        shirtNumber: "4",
        justification: "",
      }),
    );
    expect(missingReason.kind).toBe("invalid");
  });

  it("recovers stale shirt edits without retrying and keeps the entered number", async () => {
    vi.mocked(updateRosterMembership).mockRejectedValue(
      new ChampionshipApiError("stale-version"),
    );
    vi.mocked(fetchRosterMembership).mockResolvedValue({
      membership: { ...membership, version: 4, shirtNumber: 7 },
      etag: '"4"',
    });
    const state = await updateRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({
        version: "3",
        originalShirtNumber: "0",
        shirtNumber: "9",
        justification: "Atualizar número",
      }),
    );
    expect(state).toMatchObject({
      kind: "conflict",
      values: { shirtNumber: "9", justification: "Atualizar número" },
      currentMembership: { shirtNumber: 7, version: 4 },
    });
    expect(updateRosterMembership).toHaveBeenCalledTimes(1);
  });

  it("keeps user input when stale removal and transfer recovery cannot load the latest membership", async () => {
    vi.mocked(removeRosterMembership).mockRejectedValueOnce(
      new ChampionshipApiError("stale-version"),
    );
    vi.mocked(transferRosterMembership).mockRejectedValueOnce(
      new ChampionshipApiError("stale-version"),
    );
    vi.mocked(fetchRosterMembership).mockRejectedValue(
      new ChampionshipApiError("unavailable"),
    );

    const removal = await removeRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({ version: "2", justification: "Saída solicitada" }),
    );
    expect(removal).toMatchObject({
      kind: "conflict",
      values: { justification: "Saída solicitada" },
      currentMembership: null,
    });

    const transfer = await transferRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({
        version: "2",
        targetTeamId: "66666666-6666-4666-8666-666666666666",
        shirtNumber: "0",
        justification: "Transferência solicitada",
      }),
    );
    expect(transfer).toMatchObject({
      kind: "conflict",
      values: {
        shirtNumber: "0",
        justification: "Transferência solicitada",
      },
      currentMembership: null,
    });
    expect(removeRosterMembership).toHaveBeenCalledTimes(1);
    expect(transferRosterMembership).toHaveBeenCalledTimes(1);
  });

  it("maps distinct roster conflicts and keeps unexpected failures generic", async () => {
    const conflictCases = [
      ["SHIRT_NUMBER_ALREADY_ASSIGNED", "número de camisa"],
      ["ROSTER_MEMBERSHIP_INACTIVE", "histórico"],
      ["ROSTER_TRANSFER_TARGET_INVALID", "mesmo campeonato"],
    ] as const;

    for (const [code, message] of conflictCases) {
      vi.mocked(addExistingAthleteToRoster).mockRejectedValueOnce(
        new ChampionshipApiError("conflict", code),
      );
      const state = await addExistingRosterAthleteAction(
        championshipId,
        categoryId,
        teamId,
        { kind: "idle" },
        form({ athleteId, shirtNumber: "", justification: "Associar" }),
      );
      expect(state.kind).toBe("error");
      if (state.kind !== "error") throw new Error("Expected an error state.");
      expect(state.code).toBe(code);
      expect(state.message).toContain(message);
    }

    vi.mocked(createAndAddAthleteToRoster).mockRejectedValueOnce(
      new Error("internal detail must not be exposed"),
    );
    const unavailable = await createAndAddRosterAthleteAction(
      championshipId,
      categoryId,
      teamId,
      { kind: "idle" },
      form({
        fullName: "Ágata Lima",
        shirtNumber: "",
        justification: "Cadastro",
      }),
    );
    expect(unavailable.kind).toBe("error");
    if (unavailable.kind !== "error")
      throw new Error("Expected an error state.");
    expect(unavailable.message).toBe(
      "Não foi possível concluir a operação agora. Tente novamente.",
    );
    expect(unavailable.message).not.toContain("internal detail");
  });

  it("rejects unsafe versions and overlong justifications locally", async () => {
    const invalidVersion = await updateRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({
        version: "NaN",
        originalShirtNumber: "0",
        shirtNumber: "7",
        justification: "Atualizar",
      }),
    );
    expect(invalidVersion.kind).toBe("invalid");

    const longReason = await removeRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({ version: "3", justification: "x".repeat(501) }),
    );
    expect(longReason).toMatchObject({
      kind: "invalid",
      message: "A justificativa deve ter até 500 caracteres.",
    });
    expect(updateRosterMembership).not.toHaveBeenCalled();
    expect(removeRosterMembership).not.toHaveBeenCalled();
  });

  it("maps a same-category association conflict precisely", async () => {
    vi.mocked(addExistingAthleteToRoster).mockRejectedValue(
      new ChampionshipApiError(
        "conflict",
        "ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY",
      ),
    );
    await expect(
      addExistingRosterAthleteAction(
        championshipId,
        categoryId,
        teamId,
        { kind: "idle" },
        form({ athleteId, shirtNumber: "", justification: "Associar atleta" }),
      ),
    ).resolves.toMatchObject({
      kind: "error",
      code: "ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY",
      message: expect.stringContaining("transferência"),
    });
  });

  it("uses the atomic transfer and removal operations", async () => {
    vi.mocked(transferRosterMembership).mockResolvedValue({
      membership: {
        ...membership,
        teamId: "66666666-6666-4666-8666-666666666666",
      },
      etag: '"4"',
    });
    await transferRosterMembershipAction(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      { kind: "idle" },
      form({
        version: "3",
        targetTeamId: "66666666-6666-4666-8666-666666666666",
        shirtNumber: "99",
        justification: "Mudança interna",
      }),
    );
    expect(transferRosterMembership).toHaveBeenCalledTimes(1);
    expect(transferRosterMembership).toHaveBeenCalledWith(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      3,
      {
        targetTeamId: "66666666-6666-4666-8666-666666666666",
        shirtNumber: 99,
        justification: "Mudança interna",
      },
    );
    vi.mocked(removeRosterMembership).mockResolvedValue({
      membership: {
        ...membership,
        removedAt: "2026-12-02T12:00:00Z",
        version: 4,
      },
      etag: '"4"',
    });
    await expect(
      removeRosterMembershipAction(
        championshipId,
        categoryId,
        teamId,
        membershipId,
        { kind: "idle" },
        form({ version: "3", justification: "Saiu da equipe" }),
      ),
    ).resolves.toMatchObject({ kind: "removed" });
  });
});
