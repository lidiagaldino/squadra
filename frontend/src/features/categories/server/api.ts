import "server-only";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch as authorizedFetch } from "@/lib/server/quarkus-client";
import type {
  ChampionshipCategory,
  ChampionshipCategoryPage,
  VersionedChampionshipCategory,
} from "../types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const allowedConflictCodes = new Set([
  "CATEGORY_NAME_ALREADY_EXISTS",
  "CATEGORY_HAS_DEPENDENCIES",
]);

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function isCategory(value: unknown): value is ChampionshipCategory {
  const category = record(value);
  return Boolean(
    category &&
      typeof category.id === "string" &&
      uuidPattern.test(category.id) &&
      typeof category.championshipId === "string" &&
      uuidPattern.test(category.championshipId) &&
      typeof category.name === "string" &&
      Number.isSafeInteger(category.teamCount) &&
      (category.teamCount as number) >= 0 &&
      typeof category.createdAt === "string" &&
      Number.isFinite(Date.parse(category.createdAt)) &&
      typeof category.updatedAt === "string" &&
      Number.isFinite(Date.parse(category.updatedAt)) &&
      Number.isSafeInteger(category.version) &&
      (category.version as number) >= 0,
  );
}

function isCategoryPage(value: unknown): value is ChampionshipCategoryPage {
  const page = record(value);
  return Boolean(
    page &&
      Array.isArray(page.items) &&
      page.items.every(isCategory) &&
      (page.nextCursor === null ||
        (typeof page.nextCursor === "string" && page.nextCursor.length <= 256)),
  );
}

async function parseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}

async function responseError(
  response: Response,
): Promise<ChampionshipApiError> {
  let code: string | undefined;
  try {
    const problem = record(await response.clone().json());
    if (
      typeof problem?.code === "string" &&
      allowedConflictCodes.has(problem.code)
    ) {
      code = problem.code;
    }
  } catch {
    // Keep the public error generic when the response has no valid Problem Details body.
  }
  return mapResponseError(response.status, code);
}

function validateChampionshipId(championshipId: string) {
  if (!uuidPattern.test(championshipId)) {
    throw new ChampionshipApiError("not-found");
  }
}

function validateCategoryId(categoryId: string) {
  if (!uuidPattern.test(categoryId)) {
    throw new ChampionshipApiError("not-found");
  }
}

export async function fetchChampionshipCategoryPage(
  championshipId: string,
  options: {
    query?: string | null;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<ChampionshipCategoryPage> {
  validateChampionshipId(championshipId);
  const limit = options.limit ?? 20;
  const cursor = options.cursor;
  const query = options.query;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (cursor != null && (!cursor || cursor.length > 256)) ||
    (query != null &&
      (!query.trim() ||
        Array.from(query.trim().replace(/\s+/gu, " ")).length > 100))
  ) {
    throw new ChampionshipApiError("invalid");
  }
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  if (query != null) params.set("q", query);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories?${params.toString()}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  if (!isCategoryPage(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function fetchAllChampionshipCategories(
  championshipId: string,
): Promise<ChampionshipCategory[]> {
  const categories: ChampionshipCategory[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  do {
    const page = await fetchChampionshipCategoryPage(championshipId, {
      cursor,
      limit: 100,
    });
    categories.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && cursors.has(cursor)) {
      throw new ChampionshipApiError("unavailable");
    }
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return categories;
}

export async function fetchChampionshipCategory(
  championshipId: string,
  categoryId: string,
): Promise<VersionedChampionshipCategory> {
  validateChampionshipId(championshipId);
  validateCategoryId(categoryId);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  const etag = response.headers.get("ETag");
  if (
    !isCategory(payload) ||
    payload.championshipId !== championshipId ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { category: payload, etag };
}

export async function createChampionshipCategory(
  championshipId: string,
  name: string,
  justification: string,
): Promise<VersionedChampionshipCategory> {
  validateChampionshipId(championshipId);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, justification }),
    },
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  const etag = response.headers.get("ETag");
  if (
    !isCategory(payload) ||
    payload.championshipId !== championshipId ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { category: payload, etag };
}

export async function updateChampionshipCategory(
  championshipId: string,
  categoryId: string,
  expectedVersion: number,
  name: string,
  justification: string,
): Promise<VersionedChampionshipCategory> {
  validateChampionshipId(championshipId);
  validateCategoryId(categoryId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ name, justification }),
    },
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  const etag = response.headers.get("ETag");
  if (
    !isCategory(payload) ||
    payload.championshipId !== championshipId ||
    payload.version < expectedVersion ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { category: payload, etag };
}

export async function removeChampionshipCategory(
  championshipId: string,
  categoryId: string,
  expectedVersion: number,
  justification: string,
): Promise<void> {
  validateChampionshipId(championshipId);
  validateCategoryId(categoryId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/removal`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ justification }),
    },
  );
  if (!response.ok) throw await responseError(response);
}
