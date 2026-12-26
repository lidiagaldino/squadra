"use server";

import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  fetchChampionshipMember,
  replaceChampionshipMemberPermissions,
} from "@/features/collaboration/server/api";
import type {
  ChampionshipMember,
  ChampionshipMemberPermission,
} from "@/features/collaboration/types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type PermissionFormValues = {
  editChampionship: boolean;
  manageCategories: boolean;
  manageTeams: boolean;
  manageAthletes: boolean;
  justification: string;
};

export type PermissionActionState =
  | { kind: "idle"; version: number }
  | {
      kind: "invalid" | "error";
      message: string;
      values: PermissionFormValues;
      version: number;
    }
  | {
      kind: "conflict";
      message: string;
      values: PermissionFormValues;
      version: number;
      currentMember: ChampionshipMember | null;
    }
  | {
      kind: "saved";
      message: string;
      values: PermissionFormValues;
      version: number;
      member: ChampionshipMember;
    };

export async function updateCollaboratorPermissionsAction(
  championshipId: string,
  memberUserId: string,
  _previous: PermissionActionState,
  formData: FormData,
): Promise<PermissionActionState> {
  const version = Number(formData.get("version"));
  const editChampionship = formData.get("editChampionship") === "on";
  const manageCategories = formData.get("manageCategories") === "on";
  const manageTeams = formData.get("manageTeams") === "on";
  const manageAthletes = formData.get("manageAthletes") === "on";
  const justification = String(formData.get("justification") ?? "");
  const values = {
    editChampionship,
    manageCategories,
    manageTeams,
    manageAthletes,
    justification,
  };
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(memberUserId) ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    !justification.trim() ||
    [...justification.trim()].length > 500
  ) {
    return {
      kind: "invalid",
      message: "Informe uma justificativa válida, com até 500 caracteres.",
      values,
      version,
    };
  }
  try {
    const current = await fetchChampionshipMember(championshipId, memberUserId);
    if (current.member.version !== version) {
      return {
        kind: "conflict",
        message:
          "As permissões mudaram desde a consulta. Compare o estado atual antes de decidir novamente.",
        values,
        version,
        currentMember: current.member,
      };
    }
    const permissions: ChampionshipMemberPermission[] = [];
    if (editChampionship) permissions.push("EDIT_CHAMPIONSHIP");
    if (manageCategories) permissions.push("MANAGE_CATEGORIES");
    if (manageTeams) permissions.push("MANAGE_TEAMS");
    if (manageAthletes) permissions.push("MANAGE_ATHLETES");
    const result = await replaceChampionshipMemberPermissions(
      championshipId,
      memberUserId,
      version,
      permissions,
      justification,
    );
    return {
      kind: "saved",
      message: "Permissões atualizadas.",
      values,
      version: result.member.version,
      member: result.member,
    };
  } catch (error) {
    if (
      error instanceof ChampionshipApiError &&
      error.kind === "stale-version"
    ) {
      const current = await fetchChampionshipMember(
        championshipId,
        memberUserId,
      ).catch(() => null);
      return {
        kind: "conflict",
        message:
          "As permissões mudaram desde a consulta. Compare o estado atual antes de decidir novamente.",
        values,
        version,
        currentMember: current?.member ?? null,
      };
    }
    return {
      kind: "error",
      message: changeFailureMessage(error),
      values,
      version,
    };
  }
}

export async function refreshCollaboratorPermissionsAction(
  championshipId: string,
  memberUserId: string,
): Promise<ChampionshipMember | null> {
  if (!uuidPattern.test(championshipId) || !uuidPattern.test(memberUserId))
    return null;
  try {
    return (await fetchChampionshipMember(championshipId, memberUserId)).member;
  } catch {
    return null;
  }
}

function changeFailureMessage(error: unknown) {
  if (error instanceof ChampionshipApiError) {
    if (error.kind === "unauthenticated")
      return "Sua sessão expirou. Entre novamente.";
    if (error.kind === "forbidden")
      return "Somente a proprietária pode alterar permissões.";
    if (error.kind === "not-found")
      return "Esta associação não está mais disponível.";
    if (error.kind === "conflict")
      return "A proprietária não pode receber permissões de colaboradora.";
    if (error.kind === "invalid") return "Revise os campos antes de salvar.";
  }
  return "Não foi possível salvar as permissões agora.";
}
