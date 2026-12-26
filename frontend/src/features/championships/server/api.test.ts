import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth0 } from "@/lib/server/auth/auth0";
import {
  ChampionshipApiError,
  fetchChampionshipDetails,
  fetchChampionshipPage,
  updateChampionshipDetails,
} from "./api";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth/auth0", () => ({
  auth0: { getSession: vi.fn(), getAccessToken: vi.fn() },
}));
vi.mock("@opentelemetry/api", () => ({
  context: { active: vi.fn(() => ({ traceId: "trace" })) },
  propagation: {
    inject: vi.fn((_context, headers: Record<string, string>) => {
      headers.traceparent =
        "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    }),
  },
  trace: {
    getTracer: vi.fn(() => ({
      startActiveSpan: vi.fn((_name, _options, callback) =>
        callback({
          setAttribute: vi.fn(),
          setStatus: vi.fn(),
          end: vi.fn(),
        }),
      ),
    })),
  },
  metrics: {
    getMeter: vi.fn(() => ({
      createHistogram: vi.fn(() => ({ record: vi.fn() })),
      createCounter: vi.fn(() => ({ add: vi.fn() })),
    })),
  },
  SpanKind: { CLIENT: 2 },
  SpanStatusCode: { ERROR: 2 },
}));

const auth0Mock = vi.mocked(auth0);
const fetchMock = vi.fn<typeof fetch>();

describe("server-side championship listing client", () => {
  beforeEach(() => {
    auth0Mock.getSession.mockReset();
    auth0Mock.getAccessToken.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SQUADRA_API_URL", "http://quarkus.internal:8081");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("keeps the bearer token server-side and forwards W3C trace context", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: "championship-1",
              name: "City Cup",
              startDate: null,
              endDate: null,
              location: null,
              status: "DRAFT",
              isPublished: false,
              membershipRole: "OWNER",
            },
          ],
          nextCursor: "opaque-cursor",
        }),
        { status: 200 },
      ),
    );

    const result = await fetchChampionshipPage("opaque-cursor", 7);

    expect(result.items).toHaveLength(1);
    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "http://quarkus.internal:8081/api/v1/championships?limit=7&cursor=opaque-cursor",
    );
    expect(options?.method).toBe("GET");
    expect(options?.cache).toBe("no-store");
    const headers = new Headers(options?.headers);
    expect(headers.get("authorization")).toBe("Bearer server-only-token");
    expect(headers.get("traceparent")).toEqual(expect.any(String));
    expect(JSON.stringify(result)).not.toContain("server-only-token");
  });

  it("rejects invalid page limits without making an HTTP request", async () => {
    await expect(fetchChampionshipPage(null, 101)).rejects.toBeInstanceOf(
      ChampionshipApiError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed backend page payloads safely", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ items: [{ id: "bad" }] }), { status: 200 }),
    );

    await expect(fetchChampionshipPage()).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("loads a single championship through the same server-only authenticated client", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "11111111-1111-4111-8111-111111111111",
          name: "City Cup",
          description: null,
          startDate: null,
          endDate: null,
          location: null,
          timeZone: "America/Sao_Paulo",
          status: "DRAFT",
          isPublished: false,
          membershipRole: "OWNER",
          effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
          createdAt: "2026-01-10T12:00:00Z",
          updatedAt: "2026-01-10T12:00:00Z",
          version: 0,
        }),
        { status: 200 },
      ),
    );

    const details = await fetchChampionshipDetails(
      "11111111-1111-4111-8111-111111111111",
    );

    expect(details.version).toBe(0);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://quarkus.internal:8081/api/v1/championships/11111111-1111-4111-8111-111111111111",
    );
    const detailsHeaders = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(detailsHeaders.get("authorization")).toBe(
      "Bearer server-only-token",
    );
    expect(detailsHeaders.get("traceparent")).toEqual(expect.any(String));
  });

  it("sends an allowlisted merge patch and the expected version server-side", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "11111111-1111-4111-8111-111111111111",
          name: "Updated cup",
          description: null,
          startDate: null,
          endDate: null,
          location: null,
          timeZone: "America/Sao_Paulo",
          status: "DRAFT",
          isPublished: false,
          membershipRole: "OWNER",
          effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
          createdAt: "2026-01-10T12:00:00Z",
          updatedAt: "2026-01-12T12:00:00Z",
          version: 4,
        }),
        { status: 200, headers: { ETag: '"4"' } },
      ),
    );

    const result = await updateChampionshipDetails(
      "11111111-1111-4111-8111-111111111111",
      3,
      {
        name: "Updated cup",
        description: null,
        startDate: null,
        endDate: null,
        location: null,
        timeZone: "America/Sao_Paulo",
      },
    );

    expect(result.version).toBe(4);
    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "http://quarkus.internal:8081/api/v1/championships/11111111-1111-4111-8111-111111111111",
    );
    expect(options?.method).toBe("PATCH");
    expect(options?.cache).toBe("no-store");
    const headers = new Headers(options?.headers);
    expect(headers.get("authorization")).toBe("Bearer server-only-token");
    expect(headers.get("content-type")).toBe("application/merge-patch+json");
    expect(headers.get("if-match")).toBe('"3"');
    expect(headers.get("traceparent")).toEqual(expect.any(String));
    expect(JSON.parse(String(options?.body))).toEqual({
      name: "Updated cup",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
    });
    expect(JSON.stringify(result)).not.toContain("server-only-token");
  });

  it("keeps a current version when a valid no-op edit returns no new version", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "11111111-1111-4111-8111-111111111111",
          name: "Unchanged cup",
          description: null,
          startDate: null,
          endDate: null,
          location: null,
          timeZone: "America/Sao_Paulo",
          status: "DRAFT",
          isPublished: false,
          membershipRole: "OWNER",
          effectivePermissions: ["READ_CHAMPIONSHIP", "EDIT_CHAMPIONSHIP"],
          createdAt: "2026-01-10T12:00:00Z",
          updatedAt: "2026-01-10T12:00:00Z",
          version: 3,
        }),
        { status: 200 },
      ),
    );

    const result = await updateChampionshipDetails(
      "11111111-1111-4111-8111-111111111111",
      3,
      {
        name: "Unchanged cup",
        description: null,
        startDate: null,
        endDate: null,
        location: null,
        timeZone: "America/Sao_Paulo",
      },
    );

    expect(result.version).toBe(3);
  });

  it("maps stale If-Match responses without exposing the backend body", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock.mockResolvedValue(
      new Response("database version details", { status: 412 }),
    );

    await expect(
      updateChampionshipDetails("11111111-1111-4111-8111-111111111111", 3, {
        name: "Stale",
        description: null,
        startDate: null,
        endDate: null,
        location: null,
        timeZone: "America/Sao_Paulo",
      }),
    ).rejects.toMatchObject({ kind: "stale-version" });
  });

  it("maps independent conflicts and missing preconditions separately", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-token",
    } as never);
    fetchMock
      .mockResolvedValueOnce(new Response("business conflict", { status: 409 }))
      .mockResolvedValueOnce(
        new Response("If-Match required", { status: 428 }),
      );
    const fields = {
      name: "Update",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
    };

    await expect(
      updateChampionshipDetails(
        "11111111-1111-4111-8111-111111111111",
        3,
        fields,
      ),
    ).rejects.toMatchObject({ kind: "conflict" });
    await expect(
      updateChampionshipDetails(
        "11111111-1111-4111-8111-111111111111",
        3,
        fields,
      ),
    ).rejects.toMatchObject({ kind: "precondition-required" });
  });
});
