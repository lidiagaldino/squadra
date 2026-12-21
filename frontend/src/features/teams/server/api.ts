import "server-only";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch as authorizedFetch } from "@/lib/server/quarkus-client";
import type {
  ChampionshipTeam,
  ChampionshipTeamPage,
  VersionedChampionshipTeam,
} from "../types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const teamConflictCodes = new Set([
  "TEAM_NAME_ALREADY_EXISTS",
  "TEAM_HAS_DEPENDENCIES",
]);

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function isTeam(value: unknown): value is ChampionshipTeam {
  const team = record(value);
  return Boolean(
    team &&
      typeof team.id === "string" &&
      uuidPattern.test(team.id) &&
      typeof team.championshipId === "string" &&
      uuidPattern.test(team.championshipId) &&
      typeof team.categoryId === "string" &&
      uuidPattern.test(team.categoryId) &&
      typeof team.name === "string" &&
      typeof team.createdAt === "string" &&
      Number.isFinite(Date.parse(team.createdAt)) &&
      typeof team.updatedAt === "string" &&
      Number.isFinite(Date.parse(team.updatedAt)) &&
      Number.isSafeInteger(team.version) &&
      (team.version as number) >= 0,
  );
}

function isTeamPage(value: unknown): value is ChampionshipTeamPage {
  const page = record(value);
  return Boolean(
    page &&
      Array.isArray(page.items) &&
      page.items.every(isTeam) &&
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
      teamConflictCodes.has(problem.code)
    ) {
      code = problem.code;
    }
  } catch {
    // Keep errors generic when a response does not contain valid Problem Details.
  }
  return mapResponseError(response.status, code);
}

function validateIds(championshipId: string, ...ids: string[]) {
  if (
    !uuidPattern.test(championshipId) ||
    ids.some((id) => !uuidPattern.test(id))
  ) {
    throw new ChampionshipApiError("not-found");
  }
}

export async function fetchChampionshipTeamPage(
  championshipId: string,
  options: {
    categoryId?: string | null;
    query?: string | null;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<ChampionshipTeamPage> {
  validateIds(
    championshipId,
    ...(options.categoryId ? [options.categoryId] : []),
  );
  const limit = options.limit ?? 20;
  const query = options.query;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (options.cursor != null &&
      (!options.cursor || options.cursor.length > 256)) ||
    (query != null &&
      (!query.trim() ||
        Array.from(query.trim().replace(/\s+/gu, " ")).length > 100))
  ) {
    throw new ChampionshipApiError("invalid");
  }
  const params = new URLSearchParams({ limit: String(limit) });
  if (options.categoryId) params.set("categoryId", options.categoryId);
  if (options.query != null) params.set("q", options.query);
  if (options.cursor) params.set("cursor", options.cursor);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/teams?${params.toString()}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  if (!isTeamPage(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function fetchAllChampionshipTeams(
  championshipId: string,
  categoryId: string,
): Promise<ChampionshipTeam[]> {
  const teams: ChampionshipTeam[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  do {
    const page = await fetchChampionshipTeamPage(championshipId, {
      categoryId,
      cursor,
      limit: 100,
    });
    teams.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && cursors.has(cursor)) {
      throw new ChampionshipApiError("unavailable");
    }
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return teams;
}

export async function fetchChampionshipTeam(
  championshipId: string,
  categoryId: string,
  teamId: string,
): Promise<VersionedChampionshipTeam> {
  validateIds(championshipId, categoryId, teamId);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(teamId)}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  const etag = response.headers.get("ETag");
  if (
    !isTeam(payload) ||
    payload.championshipId !== championshipId ||
    payload.categoryId !== categoryId ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { team: payload, etag };
}

export async function createChampionshipTeam(
  championshipId: string,
  categoryId: string,
  name: string,
  justification: string,
): Promise<VersionedChampionshipTeam> {
  validateIds(championshipId, categoryId);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams`,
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
    !isTeam(payload) ||
    payload.championshipId !== championshipId ||
    payload.categoryId !== categoryId ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { team: payload, etag };
}

export async function updateChampionshipTeam(
  championshipId: string,
  categoryId: string,
  teamId: string,
  expectedVersion: number,
  name: string,
  justification: string,
): Promise<VersionedChampionshipTeam> {
  validateIds(championshipId, categoryId, teamId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(teamId)}`,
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
    !isTeam(payload) ||
    payload.championshipId !== championshipId ||
    payload.categoryId !== categoryId ||
    payload.id !== teamId ||
    payload.version < expectedVersion ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { team: payload, etag };
}

export async function removeChampionshipTeam(
  championshipId: string,
  categoryId: string,
  teamId: string,
  expectedVersion: number,
  justification: string,
): Promise<void> {
  validateIds(championshipId, categoryId, teamId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(teamId)}/removal`,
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
