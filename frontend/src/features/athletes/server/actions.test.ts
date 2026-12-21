import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createChampionshipAthlete,
  fetchChampionshipAthlete,
  PotentialDuplicateAthleteError,
  removeChampionshipAthlete,
  setAthletePublicRosterAuthorization,
  updateChampionshipAthlete,
} from "@/features/athletes/server/api";
import type { ChampionshipAthlete } from "@/features/athletes/types";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  createAthleteAction,
  removeAthleteAction,
  setAthletePublicAuthorizationAction,
  updateAthleteAction,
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
vi.mock("@/features/athletes/server/api", () => {
  class MockChampionshipApiError extends Error {
    constructor(
      readonly kind: string,
      readonly code?: string,
    ) {
      super(kind);
    }
  }
  class MockPotentialDuplicateAthleteError extends MockChampionshipApiError {
    constructor(readonly candidates: unknown[]) {
      super("conflict", "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION");
    }
  }
  return {
    createChampionshipAthlete: vi.fn(),
    fetchChampionshipAthlete: vi.fn(),
    PotentialDuplicateAthleteError: MockPotentialDuplicateAthleteError,
    removeChampionshipAthlete: vi.fn(),
    setAthletePublicRosterAuthorization: vi.fn(),
    updateChampionshipAthlete: vi.fn(),
  };
});

const championshipId = "11111111-1111-4111-8111-111111111111";
const athleteId = "22222222-2222-4222-8222-222222222222";
const athlete: ChampionshipAthlete = {
  id: athleteId,
  championshipId,
  fullName: "Ágata Lima",
  currentAssociations: [],
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  version: 4,
  publicRosterAuthorized: false,
};
const createMock = vi.mocked(createChampionshipAthlete);
const fetchMock = vi.mocked(fetchChampionshipAthlete);
const removeMock = vi.mocked(removeChampionshipAthlete);
const updateMock = vi.mocked(updateChampionshipAthlete);
const publicAuthorizationMock = vi.mocked(setAthletePublicRosterAuthorization);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("athlete server actions", () => {
  beforeEach(() => {
    createMock.mockReset();
    fetchMock.mockReset();
    removeMock.mockReset();
    updateMock.mockReset();
    publicAuthorizationMock.mockReset();
  });

  it("validates Unicode name and required justification before a create mutation", async () => {
    const invalid = await createAthleteAction(
      championshipId,
      { kind: "idle" },
      form({ fullName: "😀", justification: " " }),
    );
    expect(invalid).toMatchObject({
      kind: "invalid",
      values: { fullName: "😀" },
    });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("returns the approved duplicate candidates and preserves form values", async () => {
    const duplicate = {
      id: athleteId,
      fullName: athlete.fullName,
      currentAssociations: [],
    };
    createMock.mockRejectedValue(
      new PotentialDuplicateAthleteError([duplicate]),
    );
    const result = await createAthleteAction(
      championshipId,
      { kind: "idle" },
      form({ fullName: athlete.fullName, justification: "Cadastro inicial" }),
    );
    expect(result).toMatchObject({
      kind: "duplicate",
      message: "Encontramos uma atleta com nome equivalente neste campeonato.",
      values: { fullName: athlete.fullName, justification: "Cadastro inicial" },
      candidates: [duplicate],
    });
  });

  it("sends explicit homonym confirmation and returns the committed athlete", async () => {
    createMock.mockResolvedValue({ athlete, etag: '"4"' });
    const result = await createAthleteAction(
      championshipId,
      { kind: "idle" },
      form({
        fullName: athlete.fullName,
        justification: "Homônima legítima",
        confirmEquivalentName: "true",
      }),
    );
    expect(result).toMatchObject({ kind: "created", athlete });
    expect(createMock).toHaveBeenCalledWith(
      championshipId,
      athlete.fullName,
      "Homônima legítima",
      true,
    );
    const { revalidatePath } = await import("next/cache");
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/athletes`,
    );
  });

  it("allows a no-op update without a reason but requires a reason for effective changes", async () => {
    updateMock.mockResolvedValue({ athlete, etag: '"4"' });
    const noop = await updateAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        fullName: "Ágata   Lima",
        originalName: "Ágata Lima",
        version: "4",
        justification: "",
      }),
    );
    expect(noop).toMatchObject({ kind: "saved", athlete });
    expect(updateMock).toHaveBeenCalledWith(
      championshipId,
      athleteId,
      4,
      "Ágata   Lima",
      null,
      false,
    );
    const invalid = await updateAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        fullName: "Ágata Lima Silva",
        originalName: "Ágata Lima",
        version: "4",
        justification: "",
      }),
    );
    expect(invalid.kind).toBe("invalid");
    expect(updateMock).toHaveBeenCalledOnce();
  });

  it("recovers a stale update with current resource data without retrying", async () => {
    updateMock.mockRejectedValue(new ChampionshipApiError("stale-version"));
    fetchMock.mockResolvedValue({
      athlete: { ...athlete, fullName: "Ágata atualizada", version: 5 },
      etag: '"5"',
    });
    const result = await updateAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        fullName: "Ágata editada",
        originalName: athlete.fullName,
        version: "4",
        justification: "Correção",
      }),
    );
    expect(result).toMatchObject({
      kind: "conflict",
      currentAthlete: { version: 5, fullName: "Ágata atualizada" },
      values: { fullName: "Ágata editada", justification: "Correção" },
    });
    expect(updateMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(championshipId, athleteId);
  });

  it("requires removal justification and handles dependent records without retry", async () => {
    const invalid = await removeAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({ version: "4", justification: " " }),
    );
    expect(invalid.kind).toBe("invalid");
    removeMock.mockRejectedValue(
      new ChampionshipApiError("conflict", "ATHLETE_HAS_DEPENDENCIES"),
    );
    const conflict = await removeAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({ version: "4", justification: "Exclusão solicitada" }),
    );
    expect(conflict).toMatchObject({
      kind: "dependency",
      message:
        "Esta atleta possui vínculos ou outros registros e não pode ser excluída.",
    });
    expect(removeMock).toHaveBeenCalledOnce();
  });

  it("keeps the confirmation response on the deleted detail route", async () => {
    const { revalidatePath } = await import("next/cache");
    vi.mocked(revalidatePath).mockClear();
    removeMock.mockResolvedValue(undefined);
    const result = await removeAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({ version: "4", justification: "Cadastro sem dependências" }),
    );

    expect(result).toMatchObject({ kind: "removed" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("uses the latest version only after explicit recovery and preserves removal reason", async () => {
    removeMock.mockRejectedValue(new ChampionshipApiError("stale-version"));
    fetchMock.mockResolvedValue({
      athlete: { ...athlete, version: 6 },
      etag: '"6"',
    });
    const result = await removeAthleteAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({ version: "4", justification: "Remover registro duplicado" }),
    );
    expect(result).toMatchObject({
      kind: "conflict",
      currentAthlete: { version: 6 },
      values: { justification: "Remover registro duplicado" },
    });
    expect(removeMock).toHaveBeenCalledOnce();
  });

  it("requires adult eligibility, obtained authorization and justification before grant", async () => {
    const missingAttestation = await setAthletePublicAuthorizationAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        authorized: "true",
        attestsAuthorizationObtained: "true",
        justification: "Autorização confirmada",
        version: "4",
      }),
    );
    expect(missingAttestation).toMatchObject({ kind: "invalid" });
    expect(publicAuthorizationMock).not.toHaveBeenCalled();

    const missingReason = await setAthletePublicAuthorizationAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        authorized: "true",
        attestsAdultEligibility: "true",
        attestsAuthorizationObtained: "true",
        justification: " ",
        version: "4",
      }),
    );
    expect(missingReason).toMatchObject({ kind: "invalid" });
    expect(publicAuthorizationMock).not.toHaveBeenCalled();
  });

  it("sends both explicit attestations for a grant and revalidates private athlete details", async () => {
    publicAuthorizationMock.mockResolvedValue({
      athleteId,
      authorized: true,
      version: 5,
      etag: '"5"',
    });
    const result = await setAthletePublicAuthorizationAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        authorized: "true",
        attestsAdultEligibility: "true",
        attestsAuthorizationObtained: "true",
        justification: "Autorização confirmada",
        version: "4",
      }),
    );
    expect(result).toMatchObject({
      kind: "saved",
      authorized: true,
      version: 5,
      message: "Autorização registrada para uso futuro. Nada foi publicado.",
    });
    expect(publicAuthorizationMock).toHaveBeenCalledWith(
      championshipId,
      athleteId,
      4,
      {
        authorized: true,
        attestsAdultEligibility: true,
        attestsAuthorizationObtained: true,
        justification: "Autorização confirmada",
      },
    );
    const { revalidatePath } = await import("next/cache");
    expect(revalidatePath).toHaveBeenCalledWith(
      `/championships/${championshipId}/athletes/${athleteId}`,
    );
  });

  it("recovers stale authorization versions without retrying or losing form values", async () => {
    publicAuthorizationMock.mockRejectedValue(
      new ChampionshipApiError("stale-version"),
    );
    fetchMock.mockResolvedValue({
      athlete: { ...athlete, publicRosterAuthorized: true, version: 5 },
      etag: '"5"',
    });
    const result = await setAthletePublicAuthorizationAction(
      championshipId,
      athleteId,
      { kind: "idle" },
      form({
        authorized: "true",
        attestsAdultEligibility: "true",
        attestsAuthorizationObtained: "true",
        justification: "Autorização confirmada",
        version: "4",
      }),
    );
    expect(result).toMatchObject({
      kind: "conflict",
      currentAuthorization: { authorized: true, version: 5 },
      values: {
        authorized: true,
        attestsAdultEligibility: true,
        attestsAuthorizationObtained: true,
        justification: "Autorização confirmada",
      },
    });
    expect(publicAuthorizationMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(championshipId, athleteId);
  });
});
