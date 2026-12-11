import "server-only";
import { context, propagation } from "@opentelemetry/api";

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
  let response: Response;

  try {
    const apiUrl = new URL(
      "/api/v1/bootstrap",
      process.env.SQUADRA_API_URL ?? "http://localhost:8081",
    );
    const traceHeaders: Record<string, string> = {};

    propagation.inject(context.active(), traceHeaders);

    response = await fetch(apiUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...traceHeaders,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    return { kind: "unavailable" };
  }

  if (!response.ok) {
    return { kind: "unavailable" };
  }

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
}
