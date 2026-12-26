import "server-only";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch as authorizedFetch } from "@/lib/server/quarkus-client";
import type {
  ChampionshipAthlete,
  ChampionshipAthleteListItem,
  ChampionshipAthletePage,
  PotentialDuplicateAthlete,
  PublicRosterAuthorizationResult,
  VersionedChampionshipAthlete,
} from "../types";
import { normalizeAthleteName } from "../validation";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const duplicateCode = "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION";
const allowedConflictCodes = new Set([
  duplicateCode,
  "ATHLETE_HAS_DEPENDENCIES",
]);

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function isAssociation(value: unknown): boolean {
  const association = record(value);
  return Boolean(
    association &&
      typeof association.categoryId === "string" &&
      uuidPattern.test(association.categoryId) &&
      typeof association.categoryName === "string" &&
      typeof association.teamId === "string" &&
      uuidPattern.test(association.teamId) &&
      typeof association.teamName === "string" &&
      (association.shirtNumber === null ||
        (Number.isSafeInteger(association.shirtNumber) &&
          (association.shirtNumber as number) >= 0 &&
          (association.shirtNumber as number) <= 99)),
  );
}

function isAthleteListItem(
  value: unknown,
): value is ChampionshipAthleteListItem {
  const athlete = record(value);
  return Boolean(
    athlete &&
      typeof athlete.id === "string" &&
      uuidPattern.test(athlete.id) &&
      typeof athlete.fullName === "string" &&
      Array.isArray(athlete.currentAssociations) &&
      athlete.currentAssociations.every(isAssociation),
  );
}

function isAthletePage(value: unknown): value is ChampionshipAthletePage {
  const page = record(value);
  return Boolean(
    page &&
      Array.isArray(page.items) &&
      page.items.every(isAthleteListItem) &&
      (page.nextCursor === null ||
        (typeof page.nextCursor === "string" && page.nextCursor.length <= 256)),
  );
}

function isAthlete(value: unknown): value is ChampionshipAthlete {
  const athlete = record(value);
  return Boolean(
    isAthleteListItem(value) &&
      athlete &&
      typeof athlete.championshipId === "string" &&
      uuidPattern.test(athlete.championshipId) &&
      typeof athlete.createdAt === "string" &&
      Number.isFinite(Date.parse(athlete.createdAt)) &&
      typeof athlete.updatedAt === "string" &&
      Number.isFinite(Date.parse(athlete.updatedAt)) &&
      Number.isSafeInteger(athlete.version) &&
      (athlete.version as number) >= 0 &&
      typeof athlete.publicRosterAuthorized === "boolean",
  );
}

function isPotentialDuplicate(
  value: unknown,
): value is PotentialDuplicateAthlete {
  return isAthleteListItem(value);
}

async function json(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}

export class PotentialDuplicateAthleteError extends ChampionshipApiError {
  constructor(readonly candidates: PotentialDuplicateAthlete[]) {
    super("conflict", duplicateCode);
  }
}

async function responseError(
  response: Response,
): Promise<ChampionshipApiError> {
  let code: string | undefined;
  let payload: Record<string, unknown> | null = null;
  try {
    payload = record(await response.clone().json());
    if (
      typeof payload?.code === "string" &&
      allowedConflictCodes.has(payload.code)
    ) {
      code = payload.code;
    }
  } catch {
    // Malformed problem details remain a generic API error.
  }
  if (response.status === 409 && code === duplicateCode) {
    const candidates = payload?.candidates;
    if (Array.isArray(candidates) && candidates.every(isPotentialDuplicate)) {
      throw new PotentialDuplicateAthleteError(candidates);
    }
    throw new ChampionshipApiError("unavailable");
  }
  return mapResponseError(response.status, code);
}

function validateChampionshipId(championshipId: string) {
  if (!uuidPattern.test(championshipId))
    throw new ChampionshipApiError("not-found");
}

function validateAthleteId(athleteId: string) {
  if (!uuidPattern.test(athleteId)) throw new ChampionshipApiError("not-found");
}

export async function fetchChampionshipAthletePage(
  championshipId: string,
  options: {
    query?: string | null;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<ChampionshipAthletePage> {
  validateChampionshipId(championshipId);
  const limit = options.limit ?? 20;
  const { cursor, query } = options;
  const queryLength =
    query == null ? 0 : Array.from(normalizeAthleteName(query)).length;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (cursor != null && (!cursor || cursor.length > 256)) ||
    (query != null && (queryLength < 1 || queryLength > 100))
  ) {
    throw new ChampionshipApiError("invalid");
  }
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  if (query != null) params.set("q", query);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/athletes?${params.toString()}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await json(response);
  if (!isAthletePage(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function fetchChampionshipAthlete(
  championshipId: string,
  athleteId: string,
): Promise<VersionedChampionshipAthlete> {
  validateChampionshipId(championshipId);
  validateAthleteId(athleteId);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(athleteId)}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await json(response);
  const etag = response.headers.get("ETag");
  if (
    !isAthlete(payload) ||
    payload.championshipId !== championshipId ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { athlete: payload, etag };
}

export async function createChampionshipAthlete(
  championshipId: string,
  fullName: string,
  justification: string,
  confirmEquivalentName = false,
): Promise<VersionedChampionshipAthlete> {
  validateChampionshipId(championshipId);
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/athletes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, justification, confirmEquivalentName }),
    },
  );
  if (!response.ok) throw await responseError(response);
  const payload = await json(response);
  const etag = response.headers.get("ETag");
  if (
    !isAthlete(payload) ||
    payload.championshipId !== championshipId ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { athlete: payload, etag };
}

export async function updateChampionshipAthlete(
  championshipId: string,
  athleteId: string,
  expectedVersion: number,
  fullName: string,
  justification: string | null,
  confirmEquivalentName = false,
): Promise<VersionedChampionshipAthlete> {
  validateChampionshipId(championshipId);
  validateAthleteId(athleteId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(athleteId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ fullName, justification, confirmEquivalentName }),
    },
  );
  if (!response.ok) throw await responseError(response);
  const payload = await json(response);
  const etag = response.headers.get("ETag");
  if (
    !isAthlete(payload) ||
    payload.championshipId !== championshipId ||
    payload.version < expectedVersion ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { athlete: payload, etag };
}

export async function removeChampionshipAthlete(
  championshipId: string,
  athleteId: string,
  expectedVersion: number,
  justification: string,
): Promise<void> {
  validateChampionshipId(championshipId);
  validateAthleteId(athleteId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(athleteId)}/removal`,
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

export async function setAthletePublicRosterAuthorization(
  championshipId: string,
  athleteId: string,
  expectedVersion: number,
  input: {
    authorized: boolean;
    attestsAdultEligibility?: boolean;
    attestsAuthorizationObtained?: boolean;
    justification?: string | null;
  },
): Promise<PublicRosterAuthorizationResult> {
  validateChampionshipId(championshipId);
  validateAthleteId(athleteId);
  if (
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0 ||
    typeof input.authorized !== "boolean" ||
    (input.attestsAdultEligibility !== undefined &&
      typeof input.attestsAdultEligibility !== "boolean") ||
    (input.attestsAuthorizationObtained !== undefined &&
      typeof input.attestsAuthorizationObtained !== "boolean") ||
    (input.justification !== undefined &&
      input.justification !== null &&
      typeof input.justification !== "string")
  ) {
    throw new ChampionshipApiError("invalid");
  }

  const response = await authorizedFetch(
    `/api/v1/championships/${encodeURIComponent(championshipId)}/athletes/${encodeURIComponent(athleteId)}/public-authorization`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({
        authorized: input.authorized,
        ...(input.attestsAdultEligibility === undefined
          ? {}
          : { attestsAdultEligibility: input.attestsAdultEligibility }),
        ...(input.attestsAuthorizationObtained === undefined
          ? {}
          : {
              attestsAuthorizationObtained: input.attestsAuthorizationObtained,
            }),
        ...(input.justification === undefined
          ? {}
          : { justification: input.justification }),
      }),
    },
  );
  if (!response.ok) throw await responseError(response);
  const payload = record(await json(response));
  const etag = response.headers.get("ETag");
  if (
    !payload ||
    payload.athleteId !== athleteId ||
    payload.authorized !== input.authorized ||
    !Number.isSafeInteger(payload.version) ||
    (payload.version as number) < expectedVersion ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return {
    athleteId,
    authorized: input.authorized,
    version: payload.version as number,
    etag,
  };
}
