"use server";

import { revalidatePath } from "next/cache";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  createChampionshipTeam,
  fetchChampionshipTeam,
  removeChampionshipTeam,
  updateChampionshipTeam,
} from "@/features/teams/server/api";
import type { ChampionshipTeam } from "@/features/teams/types";
import {
  normalizeTeamName,
  validateTeamJustification,
  validateTeamName,
} from "@/features/teams/validation";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type TeamFormValues = {
  name: string;
  categoryId: string;
  justification: string;
  version: number;
};

export type TeamFormState =
  | { kind: "idle" }
  | { kind: "invalid" | "error"; message: string; values: TeamFormValues }
  | {
      kind: "conflict";
      message: string;
      values: TeamFormValues;
      currentTeam: ChampionshipTeam | null;
    }
  | { kind: "created" | "saved"; message: string; team: ChampionshipTeam };

export type TeamRemovalState =
  | { kind: "idle" }
  | {
      kind: "invalid" | "error" | "dependency";
      message: string;
      values: TeamFormValues;
    }
  | {
      kind: "conflict";
      message: string;
      values: TeamFormValues;
      currentTeam: ChampionshipTeam | null;
    }
  | { kind: "removed"; message: string };

function valuesFrom(formData: FormData, version = 0): TeamFormValues {
  return {
    name: String(formData.get("name") ?? ""),
    categoryId: String(formData.get("categoryId") ?? ""),
    justification: String(formData.get("justification") ?? ""),
    version,
  };
}

function validIds(championshipId: string, categoryId: string, teamId?: string) {
  return (
    uuidPattern.test(championshipId) &&
    uuidPattern.test(categoryId) &&
    (!teamId || uuidPattern.test(teamId))
  );
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ChampionshipApiError)) {
    return "Não foi possível concluir a operação agora. Tente novamente.";
  }
  if (error.kind === "unauthenticated")
    return "Sua sessão expirou. Entre novamente.";
  if (error.kind === "forbidden")
    return "Você não tem permissão para gerenciar equipes.";
  if (error.kind === "not-found")
    return "Este campeonato, categoria ou equipe não está mais disponível.";
  if (error.kind === "invalid") return "Revise os campos e tente novamente.";
  if (error.kind === "precondition-required")
    return "A versão da equipe não foi enviada. Recarregue os dados.";
  if (error.kind === "stale-version")
    return "A equipe foi alterada por outra pessoa. Revise os dados atuais antes de continuar.";
  if (error.kind === "conflict" && error.code === "TEAM_NAME_ALREADY_EXISTS") {
    return "Já existe uma equipe com esse nome nesta categoria.";
  }
  if (error.kind === "conflict" && error.code === "TEAM_HAS_DEPENDENCIES") {
    return "Esta equipe possui registros vinculados e não pode ser removida.";
  }
  return "Não foi possível concluir a operação agora. Tente novamente.";
}

function isStaleVersion(error: unknown): boolean {
  return (
    error instanceof ChampionshipApiError && error.kind === "stale-version"
  );
}

function revalidateTeamListing(championshipId: string) {
  revalidatePath(`/championships/${championshipId}/teams`);
}

function revalidateTeamCounts(championshipId: string) {
  revalidateTeamListing(championshipId);
  revalidatePath(`/championships/${championshipId}/categories`);
}

export async function createTeamAction(
  championshipId: string,
  _previous: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const values = valuesFrom(formData);
  const nameError = validateTeamName(values.name);
  const justificationError = validateTeamJustification(values.justification);
  if (
    !validIds(championshipId, values.categoryId) ||
    nameError ||
    justificationError
  ) {
    return {
      kind: "invalid",
      message:
        nameError ?? justificationError ?? "Selecione uma categoria válida.",
      values,
    };
  }
  try {
    const result = await createChampionshipTeam(
      championshipId,
      values.categoryId,
      values.name,
      values.justification,
    );
    revalidateTeamCounts(championshipId);
    return {
      kind: "created",
      message: "Equipe cadastrada.",
      team: result.team,
    };
  } catch (error) {
    return { kind: "error", message: errorMessage(error), values };
  }
}

export async function updateTeamAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  _previous: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const version = Number(formData.get("version"));
  const values = valuesFrom(formData, version);
  const originalName = String(formData.get("originalName") ?? "");
  const nameError = validateTeamName(values.name);
  const effectiveChange =
    normalizeTeamName(values.name) !== normalizeTeamName(originalName);
  const justificationError = effectiveChange
    ? validateTeamJustification(values.justification)
    : Array.from(values.justification.trim()).length > 500
      ? "A justificativa deve ter até 500 caracteres."
      : null;
  if (
    !validIds(championshipId, categoryId, teamId) ||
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
  try {
    const result = await updateChampionshipTeam(
      championshipId,
      categoryId,
      teamId,
      version,
      values.name,
      values.justification,
    );
    // Team reads use cache: no-store, and the committed response updates this form.
    return { kind: "saved", message: "Equipe atualizada.", team: result.team };
  } catch (error) {
    if (isStaleVersion(error)) {
      const currentTeam = await fetchChampionshipTeam(
        championshipId,
        categoryId,
        teamId,
      )
        .then((current) => current.team)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentTeam,
      };
    }
    return { kind: "error", message: errorMessage(error), values };
  }
}

export async function removeTeamAction(
  championshipId: string,
  categoryId: string,
  teamId: string,
  _previous: TeamRemovalState,
  formData: FormData,
): Promise<TeamRemovalState> {
  const version = Number(formData.get("version"));
  const values = valuesFrom(formData, version);
  const justificationError = validateTeamJustification(values.justification);
  if (
    !validIds(championshipId, categoryId, teamId) ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    justificationError
  ) {
    return {
      kind: "invalid",
      message: justificationError ?? "Requisição inválida.",
      values,
    };
  }
  try {
    await removeChampionshipTeam(
      championshipId,
      categoryId,
      teamId,
      version,
      values.justification,
    );
    return { kind: "removed", message: "Equipe removida permanentemente." };
  } catch (error) {
    if (isStaleVersion(error)) {
      const currentTeam = await fetchChampionshipTeam(
        championshipId,
        categoryId,
        teamId,
      )
        .then((current) => current.team)
        .catch(() => null);
      return {
        kind: "conflict",
        message: errorMessage(error),
        values,
        currentTeam,
      };
    }
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "conflict" &&
      error.code === "TEAM_HAS_DEPENDENCIES"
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
