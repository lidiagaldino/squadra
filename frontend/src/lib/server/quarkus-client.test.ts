import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { auth0 } from "@/lib/server/auth/auth0";
import { quarkusFetch } from "./quarkus-client";

const telemetryMocks = vi.hoisted(() => ({
  startActiveSpan: vi.fn(),
  metricHistogramRecord: vi.fn(),
  metricCounterAdd: vi.fn(),
  span: {
    setAttribute: vi.fn(),
    setStatus: vi.fn(),
    end: vi.fn(),
  },
}));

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
      headers.tracestate = "vendor=value";
    }),
  },
  SpanKind: { CLIENT: 2 },
  SpanStatusCode: { ERROR: 2 },
  trace: {
    getTracer: vi.fn(() => ({
      startActiveSpan: telemetryMocks.startActiveSpan,
    })),
  },
  metrics: {
    getMeter: vi.fn(() => ({
      createHistogram: vi.fn(() => ({
        record: telemetryMocks.metricHistogramRecord,
      })),
      createCounter: vi.fn(() => ({ add: telemetryMocks.metricCounterAdd })),
    })),
  },
}));

const auth0Mock = vi.mocked(auth0);
const fetchMock = vi.fn<typeof fetch>();

describe("server-only Quarkus transport", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SQUADRA_API_URL", "http://quarkus.internal:8081");
    auth0Mock.getSession.mockReset();
    auth0Mock.getAccessToken.mockReset();
    fetchMock.mockReset();
    telemetryMocks.startActiveSpan.mockReset();
    telemetryMocks.span.setAttribute.mockReset();
    telemetryMocks.span.setStatus.mockReset();
    telemetryMocks.span.end.mockReset();
    telemetryMocks.metricHistogramRecord.mockReset();
    telemetryMocks.metricCounterAdd.mockReset();
    telemetryMocks.startActiveSpan.mockImplementation(
      (_name, _options, callback) => callback(telemetryMocks.span),
    );
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque" },
    } as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-token",
    } as never);
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("uses a fixed backend origin and only forwards approved headers", async () => {
    await quarkusFetch("/api/v1/championships/example", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/merge-patch+json",
        "If-Match": '"7"',
        Authorization: "browser-token-must-not-win",
        Cookie: "browser-cookie-must-not-forward",
        Host: "attacker.example",
      },
      body: "{}",
    });

    const [url, options] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "http://quarkus.internal:8081/api/v1/championships/example",
    );
    expect(options?.cache).toBe("no-store");
    expect(options?.method).toBe("PATCH");
    expect(options?.opentelemetry).toEqual({ propagateContext: false });
    const headers = new Headers(options?.headers);
    expect(headers.get("authorization")).toBe("Bearer server-token");
    expect(headers.get("content-type")).toBe("application/merge-patch+json");
    expect(headers.get("if-match")).toBe('"7"');
    expect(headers.get("traceparent")).toEqual(expect.any(String));
    expect(headers.has("tracestate")).toBe(false);
    expect(headers.has("cookie")).toBe(false);
    expect(headers.has("host")).toBe(false);
    expect(telemetryMocks.startActiveSpan).toHaveBeenCalledWith(
      "quarkus.request",
      expect.objectContaining({
        attributes: { "http.request.method": "PATCH" },
      }),
      expect.any(Function),
    );
    expect(telemetryMocks.span.setAttribute).toHaveBeenCalledWith(
      "http.response.status_code",
      200,
    );
    expect(telemetryMocks.span.end).toHaveBeenCalledOnce();
    expect(telemetryMocks.metricHistogramRecord).toHaveBeenCalledWith(
      expect.any(Number),
      {
        "http.request.method": "PATCH",
        "squadra.request.outcome": "success",
      },
    );
    expect(telemetryMocks.metricCounterAdd).toHaveBeenCalledWith(1, {
      "http.request.method": "PATCH",
      "squadra.request.outcome": "success",
    });
  });

  it("records HTTP failures without high-cardinality URL attributes", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    await quarkusFetch(
      "/api/v1/championships/11111111-1111-4111-8111-111111111111",
    );

    expect(telemetryMocks.metricHistogramRecord).toHaveBeenCalledWith(
      expect.any(Number),
      {
        "http.request.method": "GET",
        "squadra.request.outcome": "http_error",
      },
    );
    expect(
      JSON.stringify(telemetryMocks.metricHistogramRecord.mock.calls),
    ).not.toContain("11111111-1111-4111-8111-111111111111");
  });

  it("requires a valid Auth0 session before an authenticated upstream request", async () => {
    auth0Mock.getSession.mockResolvedValue(null as never);

    await expect(quarkusFetch("/api/v1/me")).rejects.toMatchObject({
      kind: "unauthenticated",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the Auth0 token and adds a short-lived Cloud Run ID token separately", async () => {
    const audience = "https://squadra-api-iam.run.app";
    const expiresAt = Math.floor(Date.now() / 1_000) + 3_600;
    const identityPayload = Buffer.from(
      JSON.stringify({ exp: expiresAt }),
    ).toString("base64url");
    const identityToken = `header.${identityPayload}.signature`;
    vi.stubEnv("SQUADRA_API_URL", audience);
    vi.stubEnv("SQUADRA_API_IAM_AUDIENCE", audience);
    fetchMock.mockImplementation(async (input) => {
      if (String(input).startsWith("http://metadata.google.internal/")) {
        return new Response(identityToken, { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    await quarkusFetch("/api/v1/me", {
      headers: { "X-Serverless-Authorization": "Bearer browser-token" },
    });

    const [metadataRequest, metadataOptions] = fetchMock.mock.calls[0] ?? [];
    expect(new URL(String(metadataRequest)).searchParams.get("audience")).toBe(
      audience,
    );
    expect(new Headers(metadataOptions?.headers).get("Metadata-Flavor")).toBe(
      "Google",
    );
    const [, upstreamOptions] = fetchMock.mock.calls[1] ?? [];
    const upstreamHeaders = new Headers(upstreamOptions?.headers);
    expect(upstreamHeaders.get("authorization")).toBe("Bearer server-token");
    expect(upstreamHeaders.get("x-serverless-authorization")).toBe(
      `Bearer ${identityToken}`,
    );
    expect(upstreamHeaders.get("x-serverless-authorization")).not.toBe(
      "Bearer browser-token",
    );
  });

  it("fails closed if the configured Cloud Run audience differs from the API origin", async () => {
    vi.stubEnv("SQUADRA_API_IAM_AUDIENCE", "https://other-api.run.app");

    await expect(quarkusFetch("/api/v1/me")).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows only the configured API namespace and never accepts a browser host", async () => {
    await expect(
      quarkusFetch("https://attacker.example/api/v1/me"),
    ).rejects.toBeInstanceOf(ChampionshipApiError);
    await expect(quarkusFetch("/api/v2/me")).rejects.toBeInstanceOf(
      ChampionshipApiError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("can call the public health endpoint without acquiring a user token", async () => {
    await quarkusFetch("/api/v1/bootstrap", { authenticated: false });

    const [, options] = fetchMock.mock.calls[0] ?? [];
    expect(options?.headers).not.toHaveProperty("Authorization");
    expect(auth0Mock.getSession).not.toHaveBeenCalled();
    expect(auth0Mock.getAccessToken).not.toHaveBeenCalled();
  });

  it("marks upstream failures without storing their messages on the span", async () => {
    fetchMock.mockRejectedValue(new Error("sensitive upstream detail"));

    await expect(quarkusFetch("/api/v1/me")).rejects.toMatchObject({
      kind: "unavailable",
    });

    expect(telemetryMocks.span.setStatus).toHaveBeenCalledWith({ code: 2 });
    expect(telemetryMocks.span.end).toHaveBeenCalledOnce();
    expect(telemetryMocks.metricCounterAdd).toHaveBeenCalledWith(1, {
      "http.request.method": "GET",
      "squadra.request.outcome": "unavailable",
    });
    expect(telemetryMocks.span.setAttribute).not.toHaveBeenCalledWith(
      "exception.message",
      "sensitive upstream detail",
    );
  });
});
