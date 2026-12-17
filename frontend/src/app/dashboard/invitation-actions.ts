"use server";

import { ChampionshipApiError } from "@/lib/api/championships";
import type { InvitationListResult } from "@/lib/api/invitation-types";
import { fetchReceivedInvitationPage } from "@/lib/api/invitations";

function safeKind(error: unknown): "unauthenticated" | "unavailable" {
  return error instanceof ChampionshipApiError &&
    error.kind === "unauthenticated"
    ? "unauthenticated"
    : "unavailable";
}

export async function loadReceivedInvitationsAction(
  cursor?: string,
): Promise<InvitationListResult> {
  if (
    cursor !== undefined &&
    (typeof cursor !== "string" || cursor.length === 0 || cursor.length > 256)
  ) {
    return { kind: "unavailable" };
  }

  try {
    return {
      kind: "loaded",
      page: await fetchReceivedInvitationPage(cursor),
    };
  } catch (error) {
    return { kind: safeKind(error) };
  }
}

export async function retryReceivedInvitationsAction(): Promise<InvitationListResult> {
  return loadReceivedInvitationsAction();
}
