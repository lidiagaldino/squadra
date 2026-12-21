import "server-only";
import { NextResponse } from "next/server";
import { ChampionshipApiError } from "@/lib/http/api-error";

const safeResponseHeaders = ["content-type", "etag", "retry-after"] as const;

export async function passThroughQuarkusResponse(
  upstream: Response,
): Promise<NextResponse> {
  const headers = new Headers({ "Cache-Control": "no-store" });
  for (const name of safeResponseHeaders) {
    const value = upstream.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return new NextResponse(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers,
  });
}

export function sanitizedBffError(error: unknown): NextResponse {
  const status =
    error instanceof ChampionshipApiError && error.kind === "unauthenticated"
      ? 401
      : 503;
  const title =
    status === 401 ? "Authentication required" : "Service unavailable";
  return NextResponse.json(
    {
      type: "about:blank",
      title,
      status,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/problem+json",
      },
    },
  );
}
