import { type NextRequest, NextResponse } from "next/server";
import {
  passThroughQuarkusResponse,
  sanitizedBffError,
} from "@/lib/server/bff-response";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import { isSameOriginBffRequest } from "@/lib/server/same-origin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!isSameOriginBffRequest(request)) {
    return NextResponse.json(
      { type: "about:blank", title: "Forbidden", status: 403 },
      {
        status: 403,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/problem+json",
        },
      },
    );
  }

  try {
    const response = await quarkusFetch("/api/v1/bootstrap", {
      authenticated: false,
      signal: request.signal,
      timeoutMs: 5_000,
    });
    return passThroughQuarkusResponse(response);
  } catch (error) {
    return sanitizedBffError(error);
  }
}
