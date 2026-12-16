"use server";

import type { ChampionshipListResult } from "@/lib/api/championship-types";
import {
  ChampionshipApiError,
  fetchChampionshipPage,
} from "@/lib/api/championships";

function safeKind(
  error: unknown,
): Exclude<ChampionshipListResult, { kind: "loaded" }>["kind"] {
  if (!(error instanceof ChampionshipApiError)) return "unavailable";
  if (error.kind === "unauthenticated") return "unauthenticated";
  if (error.kind === "not-found") return "not-found";
  return "unavailable";
}

export async function loadChampionshipPageAction(
  cursor?: string,
): Promise<ChampionshipListResult> {
  if (
    cursor !== undefined &&
    (typeof cursor !== "string" || cursor.length > 256)
  ) {
    return { kind: "unavailable" };
  }

  try {
    return { kind: "loaded", page: await fetchChampionshipPage(cursor) };
  } catch (error) {
    return { kind: safeKind(error) };
  }
}

export async function retryChampionshipListingAction(): Promise<ChampionshipListResult> {
  return loadChampionshipPageAction();
}
