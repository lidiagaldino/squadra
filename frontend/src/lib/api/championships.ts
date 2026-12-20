import "server-only";
import { context, propagation } from "@opentelemetry/api";
import { auth0 } from "@/lib/auth/auth0";
import type {
  ChampionshipDetails,
  ChampionshipEditableFields,
  ChampionshipListItem,
  ChampionshipPage,
} from "./championship-types";

export class ChampionshipApiError extends Error {
  constructor(
    readonly kind:
      | "unauthenticated"
      | "not-found"
      | "forbidden"
      | "invalid"
      | "conflict"
      | "stale-version"
      | "precondition-required"
      | "unavailable",
    readonly code?: string,
  ) {
    super(kind);
  }
}

function apiUrl(path: string) {
  return new URL(path, process.env.SQUADRA_API_URL ?? "http://localhost:8081");
}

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

export async function authorizedFetch(
  path: string,
  request: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    headers?: Record<string, string>;
    body?: string;
  } = { method: "GET" },
): Promise<Response> {
  const session = await auth0.getSession().catch(() => null);
  if (!session) throw new ChampionshipApiError("unauthenticated");

  let token: string;
  try {
    token = (await auth0.getAccessToken()).token;
  } catch {
    throw new ChampionshipApiError("unauthenticated");
  }

  const traceHeaders: Record<string, string> = {};
  propagation.inject(context.active(), traceHeaders);

  try {
    return await fetch(apiUrl(path), {
      method: request.method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...traceHeaders,
        ...request.headers,
      },
      ...(request.body === undefined ? {} : { body: request.body }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}

export function mapResponseError(
  status: number,
  code?: string,
): ChampionshipApiError {
  if (status === 401) return new ChampionshipApiError("unauthenticated", code);
  if (status === 403) return new ChampionshipApiError("forbidden", code);
  if (status === 404) return new ChampionshipApiError("not-found", code);
  if (status === 400 || status === 422)
    return new ChampionshipApiError("invalid", code);
  if (status === 409) return new ChampionshipApiError("conflict", code);
  if (status === 412) return new ChampionshipApiError("stale-version", code);
  if (status === 428)
    return new ChampionshipApiError("precondition-required", code);
  return new ChampionshipApiError("unavailable", code);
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
  const response = await authorizedFetch(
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
  const response = await authorizedFetch(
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
  const response = await authorizedFetch(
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
