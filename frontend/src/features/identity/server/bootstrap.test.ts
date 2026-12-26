import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBootstrapStatus } from "./bootstrap";

vi.mock("server-only", () => ({}));
vi.mock("@opentelemetry/api", () => ({
  context: {
    active: vi.fn(() => ({ traceId: "active-test-context" })),
  },
  propagation: {
    inject: vi.fn(
      (_activeContext: unknown, carrier: Record<string, string>) => {
        carrier.traceparent =
          "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
      },
    ),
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

const fetchMock = vi.fn<typeof fetch>();

describe("getBootstrapStatus", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SQUADRA_API_URL", "http://api.internal:9000");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the validated backend status and propagates W3C trace context", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ service: "squadra-api", status: "UP" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(getBootstrapStatus()).resolves.toEqual({
      kind: "available",
      service: "squadra-api",
      status: "UP",
    });

    const [url, request] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).href).toBe("http://api.internal:9000/api/v1/bootstrap");
    expect(request?.cache).toBe("no-store");
    expect(request?.signal).toBeInstanceOf(AbortSignal);
    const headers = new Headers(request?.headers);
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.get("traceparent")).toBe(
      "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    );
  });

  it("returns an invalid response result for an unexpected contract", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ service: "squadra-api", status: "READY" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    await expect(getBootstrapStatus()).resolves.toEqual({
      kind: "invalid-response",
    });
  });

  it("returns unavailable when the backend responds with an HTTP error", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));

    await expect(getBootstrapStatus()).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("returns unavailable when the backend request fails", async () => {
    fetchMock.mockRejectedValue(
      new TypeError("connection details stay private"),
    );

    await expect(getBootstrapStatus()).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it("returns an invalid response result when the backend body is not JSON", async () => {
    fetchMock.mockResolvedValue(
      new Response("sensitive backend failure", { status: 200 }),
    );

    await expect(getBootstrapStatus()).resolves.toEqual({
      kind: "invalid-response",
    });
  });
});
