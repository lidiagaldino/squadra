import "server-only";
import { context, propagation } from "@opentelemetry/api";
import type { OrganizerProfile } from "@/components/layout/user-menu";
import { auth0 } from "./auth0";

export type AdminAccessResult =
  | { kind: "authenticated"; profile: OrganizerProfile }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

type CurrentUserPayload = {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string;
};

function isOptionalString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isCurrentUserPayload(value: unknown): value is CurrentUserPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const payload = value as Record<string, unknown>;

  return (
    typeof payload.id === "string" &&
    isOptionalString(payload.email) &&
    isOptionalString(payload.displayName) &&
    typeof payload.createdAt === "string"
  );
}

function optionalText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function apiUrl(path: string) {
  return new URL(path, process.env.SQUADRA_API_URL ?? "http://localhost:8081");
}

export async function getAdminAccess(): Promise<AdminAccessResult> {
  const session = await auth0.getSession().catch(() => null);

  if (!session) {
    return { kind: "unauthenticated" };
  }

  let accessToken: string;

  try {
    accessToken = (await auth0.getAccessToken()).token;
  } catch (_error) {
    return { kind: "unauthenticated" };
  }

  const traceHeaders: Record<string, string> = {};
  propagation.inject(context.active(), traceHeaders);
  const headers = {
    Accept: "application/json",
    Authorization: `Bearer ${accessToken}`,
    ...traceHeaders,
  };

  try {
    const provisioning = await fetch(apiUrl("/api/v1/me/provision"), {
      method: "POST",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    if (provisioning.status === 401) {
      return { kind: "unauthenticated" };
    }

    if (provisioning.status !== 200 && provisioning.status !== 201) {
      return { kind: "unavailable" };
    }

    const currentUser = await fetch(apiUrl("/api/v1/me"), {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    if (currentUser.status === 401) {
      return { kind: "unauthenticated" };
    }

    if (!currentUser.ok) {
      return { kind: "unavailable" };
    }

    const payload: unknown = await currentUser.json();
    if (!isCurrentUserPayload(payload)) {
      return { kind: "unavailable" };
    }

    const sessionUser = session.user as Record<string, unknown>;
    const profile: OrganizerProfile = {
      localUserId: payload.id,
      displayName:
        optionalText(payload.displayName) ??
        optionalText(sessionUser.name) ??
        "Organizadora",
      email:
        optionalText(payload.email) ?? optionalText(sessionUser.email) ?? null,
    };

    return { kind: "authenticated", profile };
  } catch {
    return { kind: "unavailable" };
  }
}
