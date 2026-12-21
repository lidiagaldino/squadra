"use server";

import { revalidatePath } from "next/cache";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  cancelChampionshipInvitation,
  fetchChampionshipMember,
  inviteChampionshipCollaborator,
  removeChampionshipMember,
} from "@/features/collaboration/server/api";
import type { ChampionshipMember } from "@/features/collaboration/types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type InviteOrganizerState =
  | { kind: "idle" }
  | { kind: "invalid" | "error"; message: string; recipientUserId: string }
  | { kind: "created"; message: string; recipientUserId: string };

export async function inviteOrganizerAction(
  championshipId: string,
  _previous: InviteOrganizerState,
  formData: FormData,
): Promise<InviteOrganizerState> {
  const recipientUserId = String(formData.get("recipientUserId") ?? "").trim();
  if (!uuidPattern.test(championshipId) || !uuidPattern.test(recipientUserId)) {
    return {
      kind: "invalid",
      message: "Informe um identificador Squadra válido.",
      recipientUserId,
    };
  }
  try {
    await inviteChampionshipCollaborator(championshipId, recipientUserId);
    revalidatePath(`/championships/${championshipId}/collaborators`);
    revalidatePath(
      `/championships/${championshipId}/collaborators/invitations`,
    );
    revalidatePath("/dashboard");
    return {
      kind: "created",
      message: "Convite enviado para a conta Squadra indicada.",
      recipientUserId,
    };
  } catch (error) {
    return {
      kind:
        error instanceof ChampionshipApiError && error.kind === "invalid"
          ? "invalid"
          : "error",
      message: invitationFailureMessage(error),
      recipientUserId,
    };
  }
}

export type SentInvitationActionState =
  | { kind: "idle" }
  | { kind: "cancelled" | "reissued"; message: string }
  | { kind: "error"; message: string };

export async function manageSentInvitationAction(
  championshipId: string,
  invitationId: string,
  _previous: SentInvitationActionState,
  formData: FormData,
): Promise<SentInvitationActionState> {
  const operation = formData.get("operation");
  if (!uuidPattern.test(championshipId) || !uuidPattern.test(invitationId)) {
    return { kind: "error", message: "Este convite não está disponível." };
  }
  try {
    if (operation === "cancel") {
      await cancelChampionshipInvitation(championshipId, invitationId);
      revalidatePath(
        `/championships/${championshipId}/collaborators/invitations`,
      );
      revalidatePath("/dashboard");
      return { kind: "cancelled", message: "Convite cancelado." };
    }
    if (operation === "reissue") {
      const recipientUserId = formData.get("recipientUserId");
      if (
        typeof recipientUserId !== "string" ||
        !uuidPattern.test(recipientUserId)
      ) {
        return {
          kind: "error",
          message: "Não foi possível renovar este convite.",
        };
      }
      await inviteChampionshipCollaborator(championshipId, recipientUserId);
      revalidatePath(
        `/championships/${championshipId}/collaborators/invitations`,
      );
      revalidatePath("/dashboard");
      return { kind: "reissued", message: "Um novo convite foi enviado." };
    }
    return { kind: "error", message: "Ação inválida." };
  } catch (error) {
    return {
      kind: "error",
      message:
        error instanceof ChampionshipApiError && error.kind === "conflict"
          ? "O convite mudou de estado. Atualize a lista antes de tentar novamente."
          : invitationFailureMessage(error),
    };
  }
}

export type RemoveCollaboratorState =
  | { kind: "idle" }
  | { kind: "invalid" | "error"; message: string; justification: string }
  | {
      kind: "conflict";
      message: string;
      justification: string;
      currentMember: ChampionshipMember | null;
    }
  | { kind: "removed"; message: string };

export async function removeCollaboratorAction(
  championshipId: string,
  memberUserId: string,
  _previous: RemoveCollaboratorState,
  formData: FormData,
): Promise<RemoveCollaboratorState> {
  const justification = String(formData.get("justification") ?? "");
  const expectedVersion = Number(formData.get("version"));
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(memberUserId) ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0 ||
    !justification.trim() ||
    [...justification.trim()].length > 500
  ) {
    return {
      kind: "invalid",
      message: "Informe uma justificativa com até 500 caracteres.",
      justification,
    };
  }
  try {
    await removeChampionshipMember(
      championshipId,
      memberUserId,
      expectedVersion,
      justification,
    );
    return { kind: "removed", message: "Acesso da colaboradora removido." };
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
          "A associação foi alterada. Confira os dados atuais antes de confirmar novamente.",
        justification,
        currentMember: current?.member ?? null,
      };
    }
    return {
      kind: "error",
      message:
        error instanceof ChampionshipApiError && error.kind === "forbidden"
          ? "Somente a proprietária pode remover colaboradoras."
          : invitationFailureMessage(error),
      justification,
    };
  }
}

function invitationFailureMessage(error: unknown): string {
  if (error instanceof ChampionshipApiError) {
    if (error.kind === "unauthenticated")
      return "Sua sessão expirou. Entre novamente.";
    if (error.kind === "forbidden")
      return "Somente a proprietária pode administrar convites.";
    if (error.kind === "not-found")
      return "Este campeonato ou convite não está disponível.";
    if (error.kind === "invalid")
      return "Verifique o identificador e tente novamente.";
    if (error.kind === "conflict")
      return "O estado mudou. Atualize a página antes de tentar novamente.";
  }
  return "Não foi possível concluir a operação. Tente novamente mais tarde.";
}
