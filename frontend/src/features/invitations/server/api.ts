import "server-only";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch as authorizedFetch } from "@/lib/server/quarkus-client";
import type { ReceivedInvitation, ReceivedInvitationPage } from "../types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const invitationStatuses = new Set([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "REVOKED",
  "REPLACED",
  "EXPIRED",
]);

function isReceivedInvitation(value: unknown): value is ReceivedInvitation {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    uuidPattern.test(item.id) &&
    typeof item.championshipId === "string" &&
    uuidPattern.test(item.championshipId) &&
    typeof item.championshipName === "string" &&
    typeof item.status === "string" &&
    invitationStatuses.has(item.status) &&
    typeof item.createdAt === "string" &&
    Number.isFinite(Date.parse(item.createdAt)) &&
    typeof item.expiresAt === "string" &&
    Number.isFinite(Date.parse(item.expiresAt))
  );
}

function isReceivedInvitationPage(
  value: unknown,
): value is ReceivedInvitationPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return (
    Array.isArray(page.items) &&
    page.items.every(isReceivedInvitation) &&
    (page.nextCursor === null ||
      (typeof page.nextCursor === "string" && page.nextCursor.length <= 256))
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}

export async function fetchReceivedInvitationPage(
  cursor?: string | null,
  limit = 20,
): Promise<ReceivedInvitationPage> {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (cursor != null && (cursor.length === 0 || cursor.length > 256))
  ) {
    throw new ChampionshipApiError("invalid");
  }

  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  const response = await authorizedFetch(
    `/api/v1/me/invitations?${params.toString()}`,
  );
  if (!response.ok) throw mapResponseError(response.status);

  const payload = await readJson(response);
  if (!isReceivedInvitationPage(payload)) {
    throw new ChampionshipApiError("unavailable");
  }
  return payload;
}

export async function fetchReceivedInvitationById(
  invitationId: string,
): Promise<ReceivedInvitation | null> {
  if (!uuidPattern.test(invitationId)) return null;

  let cursor: string | null = null;
  do {
    const page = await fetchReceivedInvitationPage(cursor, 100);
    const invitation = page.items.find((item) => item.id === invitationId);
    if (invitation) return invitation;
    cursor = page.nextCursor;
  } while (cursor);

  return null;
}

export type AcceptedInvitation = {
  invitationId: string;
  championshipId: string;
  status: "ACCEPTED";
};

function isAcceptedInvitation(
  value: unknown,
): value is { id: string; status: "ACCEPTED" } {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.id === "string" &&
    uuidPattern.test(result.id) &&
    result.status === "ACCEPTED"
  );
}

export async function acceptReceivedInvitation(
  invitationId: string,
): Promise<AcceptedInvitation> {
  if (!uuidPattern.test(invitationId)) {
    throw new ChampionshipApiError("not-found");
  }
  const invitation = await fetchReceivedInvitationById(invitationId);
  if (!invitation) throw new ChampionshipApiError("not-found");

  const response = await authorizedFetch(
    `/api/v1/me/invitations/${encodeURIComponent(invitationId)}/accept`,
    { method: "POST" },
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await readJson(response);
  if (!isAcceptedInvitation(payload) || payload.id !== invitationId) {
    throw new ChampionshipApiError("unavailable");
  }
  return {
    invitationId: payload.id,
    championshipId: invitation.championshipId,
    status: payload.status,
  };
}

export async function declineReceivedInvitation(
  invitationId: string,
): Promise<void> {
  if (!uuidPattern.test(invitationId)) {
    throw new ChampionshipApiError("not-found");
  }
  const response = await authorizedFetch(
    `/api/v1/me/invitations/${encodeURIComponent(invitationId)}/decline`,
    { method: "POST" },
  );
  if (!response.ok) throw mapResponseError(response.status);
}
