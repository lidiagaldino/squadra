"use server";

import { revalidatePath } from "next/cache";
import type { PotentialDuplicateAthlete } from "@/features/athletes/types";
import { validateAthleteName } from "@/features/athletes/validation";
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
import type { RosterMembership } from "@/features/rosters/types";
import {
  rosterShirtNumber,
  validateRosterJustification,
  validateRosterShirtNumber,
} from "@/features/rosters/validation";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type RosterFormValues = {
  athleteId: string;
  fullName: string;
  shirtNumber: string;
  justification: string;
  version: number;
  confirmEquivalentName: boolean;
  targetTeamId: string;
};

export type RosterFormState =
  | { kind: "idle" }
  | {
      kind: "invalid" | "error";
      message: string;
      values: RosterFormValues;
      code?: string;
    }
  | {
      kind: "duplicate";
      message: string;
      values: RosterFormValues;
      candidates: PotentialDuplicateAthlete[];
    }
  | {
      kind: "conflict";
      message: string;
      values: RosterFormValues;
      currentMembership: RosterMembership | null;
    }
  | {
      kind: "saved" | "removed";
      message: string;
      membership?: RosterMembership;
    };

function valuesFrom(formData: FormData): RosterFormValues {
  const versionValue = String(formData.get("version") ?? "0");
  return {
    athleteId: String(formData.get("athleteId") ?? ""),
    fullName: String(formData.get("fullName") ?? ""),
    shirtNumber: String(formData.get("shirtNumber") ?? ""),
    justification: String(formData.get("justification") ?? ""),
    version: Number(versionValue),
    confirmEquivalentName: formData.get("confirmEquivalentName") === "true",
    targetTeamId: String(formData.get("targetTeamId") ?? ""),
  };
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ChampionshipApiError)) {
    return "Não foi possível concluir a operação agora. Tente novamente.";
  }
  if (error.kind === "unauthenticated")
    return "Sua sessão expirou. Entre novamente.";
  if (error.kind === "forbidden")
    return "Você não tem permissão para administrar este elenco.";
  if (error.kind === "not-found")
    return "Este campeonato, equipe ou vínculo não está mais disponível.";
  if (error.kind === "invalid") return "Revise os campos e tente novamente.";
  if (error.kind === "precondition-required")
    return "A versão do vínculo não foi enviada. Recarregue os dados.";
  if (error.kind === "stale-version")
    return "O vínculo foi alterado por outra pessoa. Revise os dados atuais antes de continuar.";
  if (error.kind === "conflict") {
    switch (error.code) {
      case "ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY":
        return "Esta atleta já pertence a uma equipe desta categoria. Use a transferência para mudar de equipe.";
      case "SHIRT_NUMBER_ALREADY_ASSIGNED":
        return "Este número de camisa já está atribuído a uma atleta ativa nesta equipe.";
      case "ROSTER_MEMBERSHIP_INACTIVE":
        return "Este vínculo já foi encerrado e permanece no histórico.";
      case "ROSTER_TRANSFER_TARGET_INVALID":
        return "A equipe de destino precisa pertencer à mesma categoria e ao mesmo campeonato.";
    }
  }
  return "Não foi possível concluir a operação agora. Tente novamente.";
}

function isStale(error: unknown) {
  return (
    error instanceof ChampionshipApiError && error.kind === "stale-version"
  );
}

function listingPath(
  championshipId: string,
  categoryId: string,
  teamId: string,
) {
  return `/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(teamId)}/roster`;
}

export async function addExistingRosterAthleteAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  _previous: RosterFormState,
  formData: FormData,
): Promise<RosterFormState> {
  const values = valuesFrom(formData);
  const numberError = validateRosterShirtNumber(values.shirtNumber);
  const reasonError = validateRosterJustification(values.justification);
  if (
    ![championshipId, categoryId, teamId, values.athleteId].every((id) =>
      uuidPattern.test(id),
    ) ||
    numberError ||
    reasonError
  ) {
    return {
      kind: "invalid",
      message: numberError ?? reasonError ?? "Selecione uma atleta válida.",
      values,
    };
  }
  try {
    const result = await addExistingAthleteToRoster(
      championshipId,
      categoryId,
      teamId,
      {
        athleteId: values.athleteId,
        shirtNumber: rosterShirtNumber(values.shirtNumber),
        justification: values.justification,
      },
    );
    revalidatePath(listingPath(championshipId, categoryId, teamId));
    revalidatePath(
      `/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(values.athleteId)}`,
    );
    return {
      kind: "saved",
      message: "Atleta adicionada ao elenco.",
      membership: result.membership,
    };
  } catch (error) {
    return {
      kind: "error",
      message: errorMessage(error),
      values,
      code: error instanceof ChampionshipApiError ? error.code : undefined,
    };
  }
}

export async function createAndAddRosterAthleteAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  _previous: RosterFormState,
  formData: FormData,
): Promise<RosterFormState> {
  const values = valuesFrom(formData);
  const nameError = validateAthleteName(values.fullName);
  const numberError = validateRosterShirtNumber(values.shirtNumber);
  const reasonError = validateRosterJustification(values.justification);
  if (
    ![championshipId, categoryId, teamId].every((id) => uuidPattern.test(id)) ||
    nameError ||
    numberError ||
    reasonError
  ) {
    return {
      kind: "invalid",
      message:
        nameError ?? numberError ?? reasonError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    const result = await createAndAddAthleteToRoster(
      championshipId,
      categoryId,
      teamId,
      {
        fullName: values.fullName,
        shirtNumber: rosterShirtNumber(values.shirtNumber),
        confirmEquivalentName: values.confirmEquivalentName,
        justification: values.justification,
      },
    );
    revalidatePath(listingPath(championshipId, categoryId, teamId));
    revalidatePath(
      `/championships/${encodeURIComponent(championshipId)}/athletes`,
    );
    revalidatePath(
      `/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(result.membership.athleteId)}`,
    );
    return {
      kind: "saved",
      message: "Atleta cadastrada e adicionada ao elenco.",
      membership: result.membership,
    };
  } catch (error) {
    if (error instanceof PotentialRosterDuplicateError) {
      return {
        kind: "duplicate",
        message:
          "Encontramos uma atleta com nome equivalente neste campeonato.",
        values,
        candidates: error.candidates,
      };
    }
    return {
      kind: "error",
      message: errorMessage(error),
      values,
      code: error instanceof ChampionshipApiError ? error.code : undefined,
    };
  }
}

export async function updateRosterMembershipAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
  _previous: RosterFormState,
  formData: FormData,
): Promise<RosterFormState> {
  const values = valuesFrom(formData);
  const numberError = validateRosterShirtNumber(values.shirtNumber);
  const originalShirtNumber = String(formData.get("originalShirtNumber") ?? "");
  const effectiveChange =
    String(rosterShirtNumber(values.shirtNumber)) !== originalShirtNumber;
  const reasonError = effectiveChange
    ? validateRosterJustification(values.justification)
    : Array.from(values.justification).length > 500
      ? "A justificativa deve ter até 500 caracteres."
      : null;
  if (
    ![championshipId, categoryId, teamId, membershipId].every((id) =>
      uuidPattern.test(id),
    ) ||
    !Number.isSafeInteger(values.version) ||
    values.version < 0 ||
    numberError ||
    reasonError
  ) {
    return {
      kind: "invalid",
      message: numberError ?? reasonError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    const result = await updateRosterMembership(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      values.version,
      rosterShirtNumber(values.shirtNumber),
      values.justification,
    );
    revalidatePath(listingPath(championshipId, categoryId, teamId));
    revalidatePath(
      `/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(result.membership.athleteId)}`,
    );
    return {
      kind: "saved",
      message: "Número da camisa atualizado.",
      membership: result.membership,
    };
  } catch (error) {
    if (isStale(error)) {
      const currentMembership = await fetchRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
      )
        .then(({ membership }) => membership)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentMembership,
      };
    }
    return {
      kind: "error",
      message: errorMessage(error),
      values,
      code: error instanceof ChampionshipApiError ? error.code : undefined,
    };
  }
}

export async function removeRosterMembershipAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
  _previous: RosterFormState,
  formData: FormData,
): Promise<RosterFormState> {
  const values = valuesFrom(formData);
  const reasonError = validateRosterJustification(values.justification);
  if (
    !Number.isSafeInteger(values.version) ||
    values.version < 0 ||
    reasonError
  ) {
    return {
      kind: "invalid",
      message: reasonError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    const result = await removeRosterMembership(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      values.version,
      values.justification,
    );
    revalidatePath(listingPath(championshipId, categoryId, teamId));
    revalidatePath(
      `/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(result.membership.athleteId)}`,
    );
    return {
      kind: "removed",
      message:
        "Atleta removida do elenco. O cadastro e o histórico foram preservados.",
      membership: result.membership,
    };
  } catch (error) {
    if (isStale(error)) {
      const currentMembership = await fetchRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
      )
        .then(({ membership }) => membership)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentMembership,
      };
    }
    return {
      kind: "error",
      message: errorMessage(error),
      values,
      code: error instanceof ChampionshipApiError ? error.code : undefined,
    };
  }
}

export async function transferRosterMembershipAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
  _previous: RosterFormState,
  formData: FormData,
): Promise<RosterFormState> {
  const values = valuesFrom(formData);
  const numberError = validateRosterShirtNumber(values.shirtNumber);
  const reasonError = validateRosterJustification(values.justification);
  if (
    ![
      championshipId,
      categoryId,
      teamId,
      membershipId,
      values.targetTeamId,
    ].every((id) => uuidPattern.test(id)) ||
    !Number.isSafeInteger(values.version) ||
    values.version < 0 ||
    numberError ||
    reasonError
  ) {
    return {
      kind: "invalid",
      message: numberError ?? reasonError ?? "Selecione uma equipe válida.",
      values,
    };
  }
  try {
    const result = await transferRosterMembership(
      championshipId,
      categoryId,
      teamId,
      membershipId,
      values.version,
      {
        targetTeamId: values.targetTeamId,
        shirtNumber: rosterShirtNumber(values.shirtNumber),
        justification: values.justification,
      },
    );
    return {
      kind: "saved",
      message:
        "Transferência concluída; o vínculo anterior permanece no histórico.",
      membership: result.membership,
    };
  } catch (error) {
    if (isStale(error)) {
      const currentMembership = await fetchRosterMembership(
        championshipId,
        categoryId,
        teamId,
        membershipId,
      )
        .then(({ membership }) => membership)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentMembership,
      };
    }
    return {
      kind: "error",
      message: errorMessage(error),
      values,
      code: error instanceof ChampionshipApiError ? error.code : undefined,
    };
  }
}
