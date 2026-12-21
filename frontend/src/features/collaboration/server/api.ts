import "server-only";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch as authorizedFetch } from "@/lib/server/quarkus-client";
import type {
  ChampionshipMember,
  ChampionshipMemberPage,
  ChampionshipMemberPermission,
  SentChampionshipInvitation,
  SentChampionshipInvitationPage,
  VersionedChampionshipMember,
} from "../types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const permissionSet = new Set([
  "EDIT_CHAMPIONSHIP",
  "MANAGE_CATEGORIES",
  "MANAGE_TEAMS",
  "MANAGE_ATHLETES",
]);
const effectivePermissionSet = new Set([
  "READ_CHAMPIONSHIP",
  "EDIT_CHAMPIONSHIP",
  "MANAGE_CATEGORIES",
  "MANAGE_TEAMS",
  "MANAGE_ATHLETES",
]);
const invitationStatusSet = new Set([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "REVOKED",
  "REPLACED",
  "EXPIRED",
]);

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function isMember(value: unknown): value is ChampionshipMember {
  const member = record(value);
  return Boolean(
    member &&
      typeof member.userId === "string" &&
      uuidPattern.test(member.userId) &&
      (member.role === "OWNER" || member.role === "COLLABORATOR") &&
      Array.isArray(member.permissions) &&
      member.permissions.every(
        (permission) =>
          typeof permission === "string" && permissionSet.has(permission),
      ) &&
      Array.isArray(member.effectivePermissions) &&
      member.effectivePermissions.every(
        (permission) =>
          typeof permission === "string" &&
          effectivePermissionSet.has(permission),
      ) &&
      typeof member.createdAt === "string" &&
      Number.isFinite(Date.parse(member.createdAt)) &&
      typeof member.updatedAt === "string" &&
      Number.isFinite(Date.parse(member.updatedAt)) &&
      Number.isSafeInteger(member.version) &&
      (member.version as number) >= 0,
  );
}

function isMemberPage(value: unknown): value is ChampionshipMemberPage {
  const page = record(value);
  return Boolean(
    page &&
      Array.isArray(page.items) &&
      page.items.every(isMember) &&
      (page.nextCursor === null ||
        (typeof page.nextCursor === "string" && page.nextCursor.length <= 256)),
  );
}

function isInvitation(value: unknown): value is SentChampionshipInvitation {
  const item = record(value);
  return Boolean(
    item &&
      typeof item.id === "string" &&
      uuidPattern.test(item.id) &&
      typeof item.championshipId === "string" &&
      uuidPattern.test(item.championshipId) &&
      typeof item.recipientUserId === "string" &&
      uuidPattern.test(item.recipientUserId) &&
      typeof item.status === "string" &&
      invitationStatusSet.has(item.status) &&
      typeof item.createdAt === "string" &&
      Number.isFinite(Date.parse(item.createdAt)) &&
      typeof item.expiresAt === "string" &&
      Number.isFinite(Date.parse(item.expiresAt)),
  );
}

function isInvitationPage(
  value: unknown,
): value is SentChampionshipInvitationPage {
  const page = record(value);
  return Boolean(
    page &&
      Array.isArray(page.items) &&
      page.items.every(isInvitation) &&
      (page.nextCursor === null ||
        (typeof page.nextCursor === "string" && page.nextCursor.length <= 256)),
  );
}

async function json(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}

function validatePageRequest(limit: number, cursor?: string | null) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (cursor != null && (!cursor || cursor.length > 256))
  ) {
    throw new ChampionshipApiError("invalid");
  }
}

function pageQuery(limit: number, cursor?: string | null) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export async function fetchChampionshipMemberPage(
  championshipId: string,
  cursor?: string | null,
  limit = 20,
): Promise<ChampionshipMemberPage> {
  if (!uuidPattern.test(championshipId)) {
    throw new ChampionshipApiError("not-found");
  }
  validatePageRequest(limit, cursor);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/members?${pageQuery(limit, cursor)}`,
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await json(response);
  if (!isMemberPage(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function fetchChampionshipMember(
  championshipId: string,
  memberUserId: string,
): Promise<VersionedChampionshipMember> {
  if (!uuidPattern.test(championshipId) || !uuidPattern.test(memberUserId)) {
    throw new ChampionshipApiError("not-found");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/members/${encodeURIComponent(memberUserId)}`,
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await json(response);
  const etag = response.headers.get("ETag");
  if (!isMember(payload) || etag !== `"${payload.version}"`) {
    throw new ChampionshipApiError("unavailable");
  }
  return { member: payload, etag };
}

export async function fetchMyChampionshipMembership(
  championshipId: string,
): Promise<VersionedChampionshipMember> {
  if (!uuidPattern.test(championshipId)) {
    throw new ChampionshipApiError("not-found");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/members/me`,
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await json(response);
  const etag = response.headers.get("ETag");
  if (!isMember(payload) || etag !== `"${payload.version}"`) {
    throw new ChampionshipApiError("unavailable");
  }
  return { member: payload, etag };
}

export async function replaceChampionshipMemberPermissions(
  championshipId: string,
  memberUserId: string,
  expectedVersion: number,
  permissions: ChampionshipMemberPermission[],
  justification: string,
): Promise<VersionedChampionshipMember> {
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(memberUserId) ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0 ||
    !Array.isArray(permissions) ||
    permissions.some(
      (permission) =>
        permission !== "EDIT_CHAMPIONSHIP" &&
        permission !== "MANAGE_CATEGORIES" &&
        permission !== "MANAGE_TEAMS" &&
        permission !== "MANAGE_ATHLETES",
    )
  ) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/members/${encodeURIComponent(memberUserId)}/permissions`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ permissions, justification }),
    },
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await json(response);
  const etag = response.headers.get("ETag");
  if (!isMember(payload) || etag !== `"${payload.version}"`) {
    throw new ChampionshipApiError("unavailable");
  }
  return { member: payload, etag };
}

export async function removeChampionshipMember(
  championshipId: string,
  memberUserId: string,
  expectedVersion: number,
  justification: string,
): Promise<void> {
  if (
    !uuidPattern.test(championshipId) ||
    !uuidPattern.test(memberUserId) ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/members/${encodeURIComponent(memberUserId)}/removal`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ justification }),
    },
  );
  if (!response.ok) throw mapResponseError(response.status);
}

export async function fetchSentChampionshipInvitationPage(
  championshipId: string,
  cursor?: string | null,
  limit = 20,
): Promise<SentChampionshipInvitationPage> {
  if (!uuidPattern.test(championshipId)) {
    throw new ChampionshipApiError("not-found");
  }
  validatePageRequest(limit, cursor);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/invitations?${pageQuery(limit, cursor)}`,
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await json(response);
  if (!isInvitationPage(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function inviteChampionshipCollaborator(
  championshipId: string,
  recipientUserId: string,
): Promise<SentChampionshipInvitation> {
  if (!uuidPattern.test(championshipId)) {
    throw new ChampionshipApiError("not-found");
  }
  if (!uuidPattern.test(recipientUserId)) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/invitations`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientUserId }),
    },
  );
  if (!response.ok) throw mapResponseError(response.status);
  const payload = await json(response);
  if (!isInvitation(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function cancelChampionshipInvitation(
  championshipId: string,
  invitationId: string,
): Promise<void> {
  if (!uuidPattern.test(championshipId) || !uuidPattern.test(invitationId)) {
    throw new ChampionshipApiError("not-found");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/invitations/${encodeURIComponent(invitationId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) throw mapResponseError(response.status);
}

export type {
  ChampionshipMember,
  ChampionshipMemberPage,
} from "../types";
