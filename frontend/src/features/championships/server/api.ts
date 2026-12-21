import "server-only";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import type {
  ChampionshipDetails,
  ChampionshipEditableFields,
  ChampionshipListItem,
  ChampionshipPage,
} from "../types";

export { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";

const championshipIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function isOptionalString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isChampionshipListItem(value: unknown): value is ChampionshipListItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    isOptionalString(item.startDate) &&
    isOptionalString(item.endDate) &&
    isOptionalString(item.location) &&
    item.status === "DRAFT" &&
    item.isPublished === false &&
    (item.membershipRole === "OWNER" || item.membershipRole === "COLLABORATOR")
  );
}

function isChampionshipPage(value: unknown): value is ChampionshipPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return (
    Array.isArray(page.items) &&
    page.items.every(isChampionshipListItem) &&
    (page.nextCursor === null || typeof page.nextCursor === "string")
  );
}

function isChampionshipDetails(value: unknown): value is ChampionshipDetails {
  if (!isChampionshipListItem(value)) return false;
  const details = value as Record<string, unknown>;
  return (
    isOptionalString(details.description) &&
    typeof details.timeZone === "string" &&
    typeof details.createdAt === "string" &&
    typeof details.updatedAt === "string" &&
    typeof details.version === "number" &&
    Number.isSafeInteger(details.version) &&
    details.version >= 0 &&
    Array.isArray(details.effectivePermissions) &&
    details.effectivePermissions.every(
      (permission) =>
        permission === "READ_CHAMPIONSHIP" ||
        permission === "EDIT_CHAMPIONSHIP" ||
        permission === "MANAGE_CATEGORIES" ||
        permission === "MANAGE_TEAMS" ||
        permission === "MANAGE_ATHLETES",
    )
  );
}

export async function fetchChampionshipPage(
  cursor?: string | null,
  limit = 20,
): Promise<ChampionshipPage> {
  if (limit < 1 || limit > 100 || (cursor && cursor.length > 256)) {
    throw new ChampionshipApiError("invalid");
  }

  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  const response = await quarkusFetch(
    `/api/v1/championships?${params.toString()}`,
  );
  if (!response.ok) throw mapResponseError(response.status);

  try {
    const payload: unknown = await response.json();
    if (!isChampionshipPage(payload))
      throw new ChampionshipApiError("unavailable");
    return payload;
  } catch (error) {
    if (error instanceof ChampionshipApiError) throw error;
    throw new ChampionshipApiError("unavailable");
  }
}

export async function fetchChampionshipDetails(
  id: string,
): Promise<ChampionshipDetails> {
  if (!championshipIdPattern.test(id)) {
    throw new ChampionshipApiError("not-found");
  }
  const response = await quarkusFetch(
    `/api/v1/championships/${encodeURIComponent(id)}`,
  );
  if (!response.ok) throw mapResponseError(response.status);

  try {
    const payload: unknown = await response.json();
    if (!isChampionshipDetails(payload)) {
      throw new ChampionshipApiError("unavailable");
    }
    return payload;
  } catch (error) {
    if (error instanceof ChampionshipApiError) throw error;
    throw new ChampionshipApiError("unavailable");
  }
}

export async function updateChampionshipDetails(
  id: string,
  expectedVersion: number,
  fields: ChampionshipEditableFields,
): Promise<ChampionshipDetails> {
  if (
    !championshipIdPattern.test(id) ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await quarkusFetch(
    `/api/v1/championships/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/merge-patch+json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify(fields),
    },
  );
  if (!response.ok) throw mapResponseError(response.status);

  try {
    const payload: unknown = await response.json();
    if (!isChampionshipDetails(payload) || payload.version < expectedVersion) {
      throw new ChampionshipApiError("unavailable");
    }
    return payload;
  } catch (error) {
    if (error instanceof ChampionshipApiError) throw error;
    throw new ChampionshipApiError("unavailable");
  }
}
