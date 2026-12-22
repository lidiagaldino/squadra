import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import * as bootstrapRoute from "./bootstrap/route";
import { GET as getBootstrap } from "./bootstrap/route";
import * as championshipsRoute from "./championships/route";
import { GET as listChampionships } from "./championships/route";
import * as invitationsRoute from "./me/invitations/route";
import { GET as listReceivedInvitations } from "./me/invitations/route";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/quarkus-client", () => ({ quarkusFetch: vi.fn() }));

const quarkusFetchMock = vi.mocked(quarkusFetch);

function request(path: string, headers: HeadersInit = {}) {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: {
      Host: "localhost:3000",
      ...Object.fromEntries(new Headers(headers)),
    },
  });
}

describe("allowlisted BFF Route Handlers", () => {
  beforeEach(() => {
    vi.stubEnv("APP_BASE_URL", "http://localhost:3000");
    vi.stubEnv("SQUADRA_API_URL", "http://quarkus.internal:8081");
    quarkusFetchMock.mockReset();
  });

  it("exports only the explicit read methods required by browser pagination", () => {
    expect(Object.keys(championshipsRoute).sort()).toEqual(["GET", "dynamic"]);
    expect(Object.keys(invitationsRoute).sort()).toEqual(["GET", "dynamic"]);
    expect(Object.keys(bootstrapRoute).sort()).toEqual(["GET", "dynamic"]);
  });

  it("probes backend readiness through the authenticated server transport", async () => {
    quarkusFetchMock.mockResolvedValue(
      new Response(JSON.stringify({ service: "squadra-api", status: "UP" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const response = await getBootstrap(
      request("/api/v1/bootstrap", {
        Origin: "http://localhost:3000",
        "Sec-Fetch-Site": "same-origin",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      service: "squadra-api",
      status: "UP",
    });
    expect(quarkusFetchMock).toHaveBeenCalledWith(
      "/api/v1/bootstrap",
      expect.objectContaining({ authenticated: false }),
    );
  });

  it("rejects cross-origin readiness probes without calling the backend", async () => {
    const response = await getBootstrap(
      request("/api/v1/bootstrap", {
        Origin: "https://attacker.example",
        "Sec-Fetch-Site": "cross-site",
      }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(quarkusFetchMock).not.toHaveBeenCalled();
  });

  it("preserves upstream status, Problem Details and ETag while dropping Set-Cookie", async () => {
    quarkusFetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          type: "about:blank",
          title: "Stale resource version",
          status: 412,
          code: "STALE_VERSION",
        }),
        {
          status: 412,
          headers: {
            "Content-Type": "application/problem+json",
            ETag: '"8"',
            "Set-Cookie": "must-not-reach-browser",
          },
        },
      ),
    );

    const response = await listChampionships(
      request("/api/v1/championships?cursor=opaque&limit=17", {
        Origin: "http://localhost:3000",
        "Sec-Fetch-Site": "same-origin",
      }),
    );

    expect(response.status).toBe(412);
    expect(response.headers.get("ETag")).toBe('"8"');
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(response.headers.get("Content-Type")).toBe(
      "application/problem+json",
    );
    await expect(response.json()).resolves.toMatchObject({
      code: "STALE_VERSION",
    });
    expect(quarkusFetchMock).toHaveBeenCalledWith(
      "/api/v1/championships?cursor=opaque&limit=17",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("rejects invalid cursors and cross-origin requests before calling Quarkus", async () => {
    const invalidCursor = await listChampionships(
      request(`/api/v1/championships?cursor=${"x".repeat(257)}`),
    );
    const foreign = await listReceivedInvitations(
      request("/api/v1/me/invitations", {
        Origin: "https://attacker.example",
        "Sec-Fetch-Site": "cross-site",
      }),
    );

    expect(invalidCursor.status).toBe(400);
    expect(invalidCursor.headers.get("Cache-Control")).toBe("no-store");
    expect(foreign.status).toBe(403);
    expect(foreign.headers.get("Cache-Control")).toBe("no-store");
    expect(quarkusFetchMock).not.toHaveBeenCalled();
  });

  it("checks session through the server transport and returns sanitized errors", async () => {
    quarkusFetchMock.mockRejectedValue(
      new ChampionshipApiError("unauthenticated"),
    );

    const response = await listReceivedInvitations(
      request("/api/v1/me/invitations"),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      title: "Authentication required",
      status: 401,
    });
  });
});
