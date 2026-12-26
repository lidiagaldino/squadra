"use server";

import { revalidatePath } from "next/cache";
import {
  createChampionshipAthlete,
  fetchChampionshipAthlete,
  PotentialDuplicateAthleteError,
  removeChampionshipAthlete,
  setAthletePublicRosterAuthorization,
  updateChampionshipAthlete,
} from "@/features/athletes/server/api";
import type {
  ChampionshipAthlete,
  PotentialDuplicateAthlete,
} from "@/features/athletes/types";
import {
  normalizeAthleteName,
  validateAthleteJustification,
  validateAthleteName,
} from "@/features/athletes/validation";
import { ChampionshipApiError } from "@/features/championships/server/api";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type AthleteFormValues = {
  fullName: string;
  justification: string;
  version: number;
  originalName: string;
};

export type AthleteFormState =
  | { kind: "idle" }
  | {
      kind: "invalid" | "error";
      message: string;
      values: AthleteFormValues;
    }
  | {
      kind: "duplicate";
      message: string;
      values: AthleteFormValues;
      candidates: PotentialDuplicateAthlete[];
    }
  | {
      kind: "conflict";
      message: string;
      values: AthleteFormValues;
      currentAthlete: ChampionshipAthlete | null;
    }
  | {
      kind: "created" | "saved";
      message: string;
      athlete: ChampionshipAthlete;
    };

export type AthleteRemovalValues = {
  justification: string;
  version: number;
};

export type AthleteRemovalState =
  | { kind: "idle" }
  | {
      kind: "invalid" | "error" | "dependency";
      message: string;
      values: AthleteRemovalValues;
    }
  | {
      kind: "conflict";
      message: string;
      values: AthleteRemovalValues;
      currentAthlete: ChampionshipAthlete | null;
    }
  | { kind: "removed"; message: string };

export type PublicAuthorizationValues = {
  authorized: boolean;
  attestsAdultEligibility: boolean;
  attestsAuthorizationObtained: boolean;
  justification: string;
  version: number;
};

export type PublicAuthorizationState =
  | { kind: "idle" }
  | {
      kind: "invalid" | "error";
      message: string;
      values: PublicAuthorizationValues;
    }
  | {
      kind: "conflict";
      message: string;
      values: PublicAuthorizationValues;
      currentAuthorization: { authorized: boolean; version: number } | null;
    }
  | {
      kind: "saved";
      message: string;
      authorized: boolean;
      version: number;
    };

function valuesFrom(formData: FormData, version = 0): AthleteFormValues {
  return {
    fullName: String(formData.get("fullName") ?? ""),
    justification: String(formData.get("justification") ?? ""),
    version,
    originalName: String(formData.get("originalName") ?? ""),
  };
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ChampionshipApiError)) {
    return "Não foi possível concluir a operação agora. Tente novamente.";
  }
  if (error.kind === "unauthenticated")
    return "Sua sessão expirou. Entre novamente.";
  if (error.kind === "forbidden") {
    return "Você não tem permissão para administrar atletas neste campeonato.";
  }
  if (error.kind === "not-found") {
    return "Este campeonato ou cadastro não está mais disponível.";
  }
  if (error.kind === "invalid") return "Revise os campos e tente novamente.";
  if (error.kind === "precondition-required") {
    return "A versão da atleta não foi enviada. Recarregue os dados.";
  }
  if (error.kind === "stale-version") {
    return "O cadastro foi alterado por outra pessoa. Revise os dados atuais antes de continuar.";
  }
  if (error.kind === "conflict" && error.code === "ATHLETE_HAS_DEPENDENCIES") {
    return "Esta atleta possui vínculos ou outros registros e não pode ser excluída.";
  }
  return "Não foi possível concluir a operação agora. Tente novamente.";
}

function revalidateAthlete(championshipId: string, athleteId?: string) {
  revalidatePath(`/championships/${championshipId}/athletes`);
  if (athleteId) {
    revalidatePath(`/championships/${championshipId}/athletes/${athleteId}`);
    revalidatePath(
      `/championships/${championshipId}/athletes/${athleteId}/edit`,
    );
  }
}

export async function createAthleteAction(
  championshipId: string,
  _previous: AthleteFormState,
  formData: FormData,
): Promise<AthleteFormState> {
  const values = valuesFrom(formData);
  const nameError = validateAthleteName(values.fullName);
  const justificationError = validateAthleteJustification(values.justification);
  if (!uuidPattern.test(championshipId) || nameError || justificationError) {
    return {
      kind: "invalid",
      message: nameError ?? justificationError ?? "Requisição inválida.",
      values,
    };
  }
  const confirmEquivalentName =
    formData.get("confirmEquivalentName") === "true";
  try {
    const result = await createChampionshipAthlete(
      championshipId,
      values.fullName,
      values.justification,
      confirmEquivalentName,
    );
    revalidateAthlete(championshipId, result.athlete.id);
    return {
      kind: "created",
      message: "Atleta cadastrada.",
      athlete: result.athlete,
    };
  } catch (error) {
    if (error instanceof PotentialDuplicateAthleteError) {
      return {
        kind: "duplicate",
        message:
          "Encontramos uma atleta com nome equivalente neste campeonato.",
        values,
        candidates: error.candidates,
      };
    }
    return { kind: "error", message: errorMessage(error), values };
  }
}

export async function updateAthleteAction(
  championshipId: string,
  athleteId: string,
  _previous: AthleteFormState,
  formData: FormData,
): Promise<AthleteFormState> {
  const version = Number(formData.get("version"));
  const values = valuesFrom(formData, version);
  const nameError = validateAthleteName(values.fullName);
  const effectiveChange =
    normalizeAthleteName(values.fullName) !==
    normalizeAthleteName(values.originalName);
  const justificationError = effectiveChange
    ? validateAthleteJustification(values.justification)
    : values.justification === ""
      ? null
      : validateAthleteJustification(values.justification);
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(athleteId) ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    nameError ||
    justificationError
  ) {
    return {
      kind: "invalid",
      message: nameError ?? justificationError ?? "Requisição inválida.",
      values,
    };
  }
  const confirmEquivalentName =
    formData.get("confirmEquivalentName") === "true";
  try {
    const result = await updateChampionshipAthlete(
      championshipId,
      athleteId,
      version,
      values.fullName,
      values.justification === "" && !effectiveChange
        ? null
        : values.justification,
      confirmEquivalentName,
    );
    revalidateAthlete(championshipId, athleteId);
    return {
      kind: "saved",
      message: "Cadastro atualizado.",
      athlete: result.athlete,
    };
  } catch (error) {
    if (error instanceof PotentialDuplicateAthleteError) {
      return {
        kind: "duplicate",
        message:
          "Encontramos uma atleta com nome equivalente neste campeonato.",
        values,
        candidates: error.candidates,
      };
    }
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "stale-version"
    ) {
      const currentAthlete = await fetchChampionshipAthlete(
        championshipId,
        athleteId,
      )
        .then((current) => current.athlete)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentAthlete,
      };
    }
    return { kind: "error", message: errorMessage(error), values };
  }
}

export async function removeAthleteAction(
  championshipId: string,
  athleteId: string,
  _previous: AthleteRemovalState,
  formData: FormData,
): Promise<AthleteRemovalState> {
  const values = {
    justification: String(formData.get("justification") ?? ""),
    version: Number(formData.get("version")),
  };
  const justificationError = validateAthleteJustification(values.justification);
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(athleteId) ||
    !Number.isSafeInteger(values.version) ||
    values.version < 0 ||
    justificationError
  ) {
    return {
      kind: "invalid",
      message: justificationError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    await removeChampionshipAthlete(
      championshipId,
      athleteId,
      values.version,
      values.justification,
    );
    return { kind: "removed", message: "Atleta excluída permanentemente." };
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "stale-version"
    ) {
      const currentAthlete = await fetchChampionshipAthlete(
        championshipId,
        athleteId,
      )
        .then((current) => current.athlete)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentAthlete,
      };
    }
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "conflict" &&
      error.code === "ATHLETE_HAS_DEPENDENCIES"
    ) {
      return {
        kind: "dependency",
        message: errorMessage(error),
        values,
      };
    }
    return { kind: "error", message: errorMessage(error), values };
  }
}

export async function setAthletePublicAuthorizationAction(
  championshipId: string,
  athleteId: string,
  _previous: PublicAuthorizationState,
  formData: FormData,
): Promise<PublicAuthorizationState> {
  const authorizedValue = String(formData.get("authorized") ?? "");
  const values: PublicAuthorizationValues = {
    authorized: authorizedValue === "true",
    attestsAdultEligibility: formData.get("attestsAdultEligibility") === "true",
    attestsAuthorizationObtained:
      formData.get("attestsAuthorizationObtained") === "true",
    justification: String(formData.get("justification") ?? ""),
    version: Number(formData.get("version")),
  };
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(athleteId) ||
    (authorizedValue !== "true" && authorizedValue !== "false") ||
    !Number.isSafeInteger(values.version) ||
    values.version < 0
  ) {
    return {
      kind: "invalid",
      message: "Não foi possível validar a autorização. Recarregue os dados.",
      values,
    };
  }
  if (values.authorized && !values.attestsAdultEligibility) {
    return {
      kind: "invalid",
      message: "Confirme que a atleta é adulta e elegível.",
      values,
    };
  }
  if (values.authorized && !values.attestsAuthorizationObtained) {
    return {
      kind: "invalid",
      message: "Confirme que a autorização de divulgação foi obtida.",
      values,
    };
  }
  const justificationError = validateAthleteJustification(values.justification);
  if (justificationError) {
    return { kind: "invalid", message: justificationError, values };
  }

  try {
    const result = await setAthletePublicRosterAuthorization(
      championshipId,
      athleteId,
      values.version,
      {
        authorized: values.authorized,
        ...(values.authorized
          ? {
              attestsAdultEligibility: values.attestsAdultEligibility,
              attestsAuthorizationObtained: values.attestsAuthorizationObtained,
            }
          : {}),
        justification: values.justification,
      },
    );
    revalidateAthlete(championshipId, athleteId);
    return {
      kind: "saved",
      message: result.authorized
        ? "Autorização registrada para uso futuro. Nada foi publicado."
        : "Autorização revogada. Nada foi publicado.",
      authorized: result.authorized,
      version: result.version,
    };
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "stale-version"
    ) {
      const currentAthlete = await fetchChampionshipAthlete(
        championshipId,
        athleteId,
      )
        .then((current) => ({
          authorized: current.athlete.publicRosterAuthorized,
          version: current.athlete.version,
        }))
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentAuthorization: currentAthlete,
      };
    }
    return { kind: "error", message: errorMessage(error), values };
  }
}
