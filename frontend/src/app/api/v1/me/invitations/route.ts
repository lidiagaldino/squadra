import { type NextRequest, NextResponse } from "next/server";
import { ChampionshipApiError } from "@/lib/http/api-error";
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

  const query = request.nextUrl.searchParams;
  if ([...query.keys()].some((key) => key !== "cursor" && key !== "limit")) {
    return invalidRequest();
  }

  const cursor = query.get("cursor");
  const rawLimit = query.get("limit");
  if (
    (cursor !== null && (cursor.length === 0 || cursor.length > 256)) ||
    (rawLimit !== null && !/^(?:[1-9]|[1-9][0-9]|100)$/u.test(rawLimit))
  ) {
    return invalidRequest();
  }

  const upstreamQuery = new URLSearchParams();
  if (cursor !== null) upstreamQuery.set("cursor", cursor);
  if (rawLimit !== null) upstreamQuery.set("limit", rawLimit);
  const path = `/api/v1/me/invitations${
    upstreamQuery.size > 0 ? `?${upstreamQuery.toString()}` : ""
  }`;

  try {
    const response = await quarkusFetch(path, {
      method: "GET",
      signal: request.signal,
    });
    return passThroughQuarkusResponse(response);
  } catch (error) {
    if (error instanceof ChampionshipApiError && error.kind === "invalid") {
      return invalidRequest();
    }
    return sanitizedBffError(error);
  }
}

function invalidRequest(): NextResponse {
  return NextResponse.json(
    { type: "about:blank", title: "Invalid request", status: 400 },
    {
      status: 400,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/problem+json",
      },
    },
  );
}
