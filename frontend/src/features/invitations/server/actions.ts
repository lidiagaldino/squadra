"use server";

import { revalidatePath } from "next/cache";
import { ChampionshipApiError } from "@/features/championships/server/api";
import {
  acceptReceivedInvitation,
  declineReceivedInvitation,
} from "@/features/invitations/server/api";
import type { InvitationActionResult } from "@/features/invitations/types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function mapFailure(error: unknown): InvitationActionResult {
  if (!(error instanceof ChampionshipApiError)) return { kind: "unavailable" };
  if (error.kind === "unauthenticated") return { kind: "unauthenticated" };
  if (error.kind === "not-found") return { kind: "not-found" };
  if (error.kind === "conflict") return { kind: "conflict" };
  return { kind: "unavailable" };
}

export async function acceptInvitationAction(
  invitationId: string,
): Promise<InvitationActionResult> {
  if (typeof invitationId !== "string" || !uuidPattern.test(invitationId)) {
    return { kind: "not-found" };
  }

  try {
    const accepted = await acceptReceivedInvitation(invitationId);
    revalidatePath("/dashboard");
    revalidatePath(`/championships/${accepted.championshipId}`);
    revalidatePath(`/invitations/${invitationId}`);
    return { kind: "accepted", championshipId: accepted.championshipId };
  } catch (error) {
    return mapFailure(error);
  }
}

export async function declineInvitationAction(
  invitationId: string,
): Promise<InvitationActionResult> {
  if (typeof invitationId !== "string" || !uuidPattern.test(invitationId)) {
    return { kind: "not-found" };
  }

  try {
    await declineReceivedInvitation(invitationId);
    revalidatePath("/dashboard");
    revalidatePath(`/invitations/${invitationId}`);
    return { kind: "declined" };
  } catch (error) {
    return mapFailure(error);
  }
}
