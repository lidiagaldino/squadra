import type {
  InvitationListResult,
  ReceivedInvitation,
  ReceivedInvitationPage,
} from "@/features/invitations/types";
import { fetchBff } from "@/lib/http/browser-bff";

const invitationStatuses = new Set([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "REVOKED",
  "REPLACED",
  "EXPIRED",
]);
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function isInvitation(value: unknown): value is ReceivedInvitation {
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

function isPage(value: unknown): value is ReceivedInvitationPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return (
    Array.isArray(page.items) &&
    page.items.every(isInvitation) &&
    (page.nextCursor === null ||
      (typeof page.nextCursor === "string" && page.nextCursor.length <= 256))
  );
}

export async function fetchReceivedInvitationPageFromBff(
  cursor?: string | null,
): Promise<InvitationListResult> {
  if (cursor != null && (cursor.length === 0 || cursor.length > 256)) {
    return { kind: "unavailable" };
  }

  const query = new URLSearchParams();
  if (cursor) query.set("cursor", cursor);
  const path = `/api/v1/me/invitations${query.size ? `?${query.toString()}` : ""}`;

  try {
    const response = await fetchBff(path);
    if (response.status === 401) return { kind: "unauthenticated" };
    if (!response.ok) return { kind: "unavailable" };

    const payload: unknown = await response.json();
    return isPage(payload)
      ? { kind: "loaded", page: payload }
      : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
