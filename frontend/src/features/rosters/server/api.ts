import "server-only";
import type { PotentialDuplicateAthlete } from "@/features/athletes/types";
import { ChampionshipApiError, mapResponseError } from "@/lib/http/api-error";
import { quarkusFetch as authorizedFetch } from "@/lib/server/quarkus-client";
import type {
  RosterMembership,
  RosterPage,
  VersionedRosterMembership,
} from "../types";

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const maxRosterCursorLength = 2048;
const duplicateCode = "POSSIBLE_DUPLICATE_REQUIRES_CONFIRMATION";
const rosterConflictCodes = new Set([
  duplicateCode,
  "ATHLETE_ALREADY_ASSOCIATED_IN_CATEGORY",
  "SHIRT_NUMBER_ALREADY_ASSIGNED",
  "ROSTER_MEMBERSHIP_INACTIVE",
  "ROSTER_MEMBERSHIP_VERSION_STALE",
  "ROSTER_TRANSFER_TARGET_INVALID",
]);

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function isRosterItem(value: unknown): value is import("../types").RosterItem {
  const item = object(value);
  return Boolean(
    item &&
      typeof item.membershipId === "string" &&
      uuidPattern.test(item.membershipId) &&
      typeof item.athleteId === "string" &&
      uuidPattern.test(item.athleteId) &&
      typeof item.fullName === "string" &&
      (item.shirtNumber === null ||
        (Number.isSafeInteger(item.shirtNumber) &&
          (item.shirtNumber as number) >= 0 &&
          (item.shirtNumber as number) <= 99)) &&
      typeof item.associatedAt === "string" &&
      Number.isFinite(Date.parse(item.associatedAt)) &&
      Number.isSafeInteger(item.version) &&
      (item.version as number) >= 0,
  );
}

function isRosterMembership(value: unknown): value is RosterMembership {
  const membership = object(value);
  return Boolean(
    membership &&
      typeof membership.membershipId === "string" &&
      uuidPattern.test(membership.membershipId) &&
      typeof membership.athleteId === "string" &&
      uuidPattern.test(membership.athleteId) &&
      typeof membership.fullName === "string" &&
      typeof membership.associatedAt === "string" &&
      Number.isFinite(Date.parse(membership.associatedAt)) &&
      (membership.shirtNumber === null ||
        (Number.isSafeInteger(membership.shirtNumber) &&
          (membership.shirtNumber as number) >= 0 &&
          (membership.shirtNumber as number) <= 99)) &&
      Number.isSafeInteger(membership.version) &&
      (membership.version as number) >= 0 &&
      membership &&
      (membership.removedAt === null ||
        (typeof membership.removedAt === "string" &&
          Number.isFinite(Date.parse(membership.removedAt)))),
  );
}

function isMutationMembership(value: unknown): value is RosterMembership {
  const membership = object(value);
  return Boolean(
    membership &&
      typeof membership.membershipId === "string" &&
      uuidPattern.test(membership.membershipId) &&
      typeof membership.athleteId === "string" &&
      uuidPattern.test(membership.athleteId) &&
      typeof membership.associatedAt === "string" &&
      Number.isFinite(Date.parse(membership.associatedAt)) &&
      (membership.shirtNumber === null ||
        (Number.isSafeInteger(membership.shirtNumber) &&
          (membership.shirtNumber as number) >= 0 &&
          (membership.shirtNumber as number) <= 99)) &&
      Number.isSafeInteger(membership.version) &&
      (membership.version as number) >= 0 &&
      (membership.removedAt === null ||
        (typeof membership.removedAt === "string" &&
          Number.isFinite(Date.parse(membership.removedAt)))),
  );
}

function isRosterPage(value: unknown): value is RosterPage {
  const page = object(value);
  return Boolean(
    page &&
      Array.isArray(page.items) &&
      page.items.every(isRosterItem) &&
      (page.nextCursor === null ||
        (typeof page.nextCursor === "string" &&
          page.nextCursor.length <= maxRosterCursorLength)),
  );
}

async function parseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ChampionshipApiError("unavailable");
  }
}

function validateIds(...ids: string[]) {
  if (ids.some((id) => !uuidPattern.test(id))) {
    throw new ChampionshipApiError("not-found");
  }
}

async function responseError(
  response: Response,
): Promise<ChampionshipApiError> {
  let code: string | undefined;
  let payload: Record<string, unknown> | null = null;
  try {
    payload = object(await response.clone().json());
    if (
      typeof payload?.code === "string" &&
      rosterConflictCodes.has(payload.code)
    ) {
      code = payload.code;
    }
  } catch {
    // Keep malformed Problem Details generic.
  }
  if (response.status === 409 && code === duplicateCode) {
    const candidates = payload?.candidates;
    if (
      Array.isArray(candidates) &&
      candidates.every((candidate) => {
        const athlete = object(candidate);
        return Boolean(
          athlete &&
            typeof athlete.id === "string" &&
            uuidPattern.test(athlete.id) &&
            typeof athlete.fullName === "string" &&
            Array.isArray(athlete.currentAssociations),
        );
      })
    ) {
      throw new PotentialRosterDuplicateError(
        candidates as PotentialDuplicateAthlete[],
      );
    }
    throw new ChampionshipApiError("unavailable");
  }
  return mapResponseError(response.status, code);
}

export class PotentialRosterDuplicateError extends ChampionshipApiError {
  constructor(readonly candidates: PotentialDuplicateAthlete[]) {
    super("conflict", duplicateCode);
  }
}

function rosterPath(
  championshipId: string,
  categoryId: string,
  teamId: string,
) {
  return `/api/v1/championships/${encodeURIComponent(championshipId)}/categories/${encodeURIComponent(categoryId)}/teams/${encodeURIComponent(teamId)}/roster`;
}

function assertPageOptions(options: {
  query?: string | null;
  cursor?: string | null;
  limit?: number;
}) {
  const limit = options.limit ?? 20;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (options.cursor != null &&
      (!options.cursor || options.cursor.length > maxRosterCursorLength)) ||
    (options.query != null &&
      (Array.from(options.query.trim().replace(/\s+/gu, " ")).length < 1 ||
        Array.from(options.query.trim().replace(/\s+/gu, " ")).length > 100))
  ) {
    throw new ChampionshipApiError("invalid");
  }
}

export async function fetchChampionshipRosterPage(
  championshipId: string,
  categoryId: string,
  teamId: string,
  options: {
    query?: string | null;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<RosterPage> {
  validateIds(championshipId, categoryId, teamId);
  assertPageOptions(options);
  const params = new URLSearchParams({ limit: String(options.limit ?? 20) });
  if (options.query != null) params.set("q", options.query);
  if (options.cursor) params.set("cursor", options.cursor);
  const response = await authorizedFetch(
    `${rosterPath(championshipId, categoryId, teamId)}?${params.toString()}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  if (!isRosterPage(payload)) throw new ChampionshipApiError("unavailable");
  return payload;
}

export async function fetchAllChampionshipRosterCount(
  championshipId: string,
  categoryId: string,
  teamId: string,
): Promise<number> {
  let count = 0;
  let cursor: string | null = null;
  const seen = new Set<string>();
  do {
    const page = await fetchChampionshipRosterPage(
      championshipId,
      categoryId,
      teamId,
      {
        limit: 100,
        cursor,
      },
    );
    count += page.items.length;
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor))
      throw new ChampionshipApiError("unavailable");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return count;
}

export async function fetchRosterMembership(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
): Promise<VersionedRosterMembership> {
  validateIds(championshipId, categoryId, teamId, membershipId);
  const response = await authorizedFetch(
    `${rosterPath(championshipId, categoryId, teamId)}/${encodeURIComponent(membershipId)}`,
  );
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  const etag = response.headers.get("ETag");
  if (!isRosterMembership(payload) || etag !== `"${payload.version}"`) {
    throw new ChampionshipApiError("unavailable");
  }
  return { membership: payload, etag };
}

async function mutationResponse(
  response: Response,
  expectedVersion?: number,
): Promise<VersionedRosterMembership> {
  if (!response.ok) throw await responseError(response);
  const payload = await parseJson(response);
  const etag = response.headers.get("ETag");
  if (
    !isMutationMembership(payload) ||
    (expectedVersion !== undefined && payload.version < expectedVersion) ||
    etag !== `"${payload.version}"`
  ) {
    throw new ChampionshipApiError("unavailable");
  }
  return { membership: payload, etag };
}

export async function addExistingAthleteToRoster(
  championshipId: string,
  categoryId: string,
  teamId: string,
  values: {
    athleteId: string;
    shirtNumber: number | null;
    justification: string;
  },
): Promise<VersionedRosterMembership> {
  validateIds(championshipId, categoryId, teamId, values.athleteId);
  const response = await authorizedFetch(
    rosterPath(championshipId, categoryId, teamId),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  );
  return mutationResponse(response);
}

export async function createAndAddAthleteToRoster(
  championshipId: string,
  categoryId: string,
  teamId: string,
  values: {
    fullName: string;
    shirtNumber: number | null;
    confirmEquivalentName: boolean;
    justification: string;
  },
): Promise<VersionedRosterMembership> {
  validateIds(championshipId, categoryId, teamId);
  const response = await authorizedFetch(
    `${rosterPath(championshipId, categoryId, teamId)}/athletes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    },
  );
  return mutationResponse(response);
}

export async function updateRosterMembership(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
  expectedVersion: number,
  shirtNumber: number | null,
  justification: string,
): Promise<VersionedRosterMembership> {
  validateIds(championshipId, categoryId, teamId, membershipId);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new ChampionshipApiError("invalid");
  }
  const response = await authorizedFetch(
    `${rosterPath(championshipId, categoryId, teamId)}/${encodeURIComponent(membershipId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ shirtNumber, justification }),
    },
  );
  return mutationResponse(response, expectedVersion);
}

export async function removeRosterMembership(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
  expectedVersion: number,
  justification: string,
): Promise<VersionedRosterMembership> {
  validateIds(championshipId, categoryId, teamId, membershipId);
  const response = await authorizedFetch(
    `${rosterPath(championshipId, categoryId, teamId)}/${encodeURIComponent(membershipId)}/removal`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify({ justification }),
    },
  );
  return mutationResponse(response, expectedVersion);
}

export async function transferRosterMembership(
  championshipId: string,
  categoryId: string,
  teamId: string,
  membershipId: string,
  expectedVersion: number,
  values: {
    targetTeamId: string;
    shirtNumber: number | null;
    justification: string;
  },
): Promise<VersionedRosterMembership> {
  validateIds(
    championshipId,
    categoryId,
    teamId,
    membershipId,
    values.targetTeamId,
  );
  const response = await authorizedFetch(
    `${rosterPath(championshipId, categoryId, teamId)}/${encodeURIComponent(membershipId)}/transfer`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${expectedVersion}"`,
      },
      body: JSON.stringify(values),
    },
  );
  return mutationResponse(response);
}
