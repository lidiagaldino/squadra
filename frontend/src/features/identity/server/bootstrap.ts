import "server-only";
import { quarkusFetch } from "@/lib/server/quarkus-client";

type BootstrapPayload = {
  service: string;
  status: "UP" | "DOWN";
};

export type BootstrapStatusResult =
  | ({ kind: "available" } & BootstrapPayload)
  | { kind: "unavailable" }
  | { kind: "invalid-response" };

function isBootstrapPayload(value: unknown): value is BootstrapPayload {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const payload = value as Record<string, unknown>;
  return (
    typeof payload.service === "string" &&
    payload.service.length > 0 &&
    (payload.status === "UP" || payload.status === "DOWN")
  );
}

export async function getBootstrapStatus(): Promise<BootstrapStatusResult> {
  try {
    const response = await quarkusFetch("/api/v1/bootstrap", {
      authenticated: false,
      timeoutMs: 5_000,
    });

    if (!response.ok) return { kind: "unavailable" };

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { kind: "invalid-response" };
    }

    if (!isBootstrapPayload(payload)) {
      return { kind: "invalid-response" };
    }

    return { kind: "available", ...payload };
  } catch {
    return { kind: "unavailable" };
  }
}
