import type {
  ChampionshipListItem,
  ChampionshipListResult,
  ChampionshipPage,
} from "@/features/championships/types";
import { fetchBff } from "@/lib/http/browser-bff";

function isListItem(value: unknown): value is ChampionshipListItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    (item.startDate === null || typeof item.startDate === "string") &&
    (item.endDate === null || typeof item.endDate === "string") &&
    (item.location === null || typeof item.location === "string") &&
    item.status === "DRAFT" &&
    item.isPublished === false &&
    (item.membershipRole === "OWNER" || item.membershipRole === "COLLABORATOR")
  );
}

function isPage(value: unknown): value is ChampionshipPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Record<string, unknown>;
  return (
    Array.isArray(page.items) &&
    page.items.every(isListItem) &&
    (page.nextCursor === null ||
      (typeof page.nextCursor === "string" && page.nextCursor.length <= 256))
  );
}

export async function fetchChampionshipPageFromBff(
  cursor?: string | null,
): Promise<ChampionshipListResult> {
  if (cursor != null && (cursor.length === 0 || cursor.length > 256)) {
    return { kind: "unavailable" };
  }

  const query = new URLSearchParams();
  if (cursor) query.set("cursor", cursor);
  const path = `/api/v1/championships${query.size ? `?${query.toString()}` : ""}`;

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
