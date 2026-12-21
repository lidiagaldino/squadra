import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChampionshipApiError } from "@/lib/http/api-error";
import { auth0 } from "@/lib/server/auth/auth0";
import { quarkusFetch } from "./quarkus-client";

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
    const headers = new Headers(options?.headers);
    expect(headers.get("authorization")).toBe("Bearer server-token");
    expect(headers.get("content-type")).toBe("application/merge-patch+json");
    expect(headers.get("if-match")).toBe('"7"');
    expect(headers.get("traceparent")).toEqual(expect.any(String));
    expect(headers.has("cookie")).toBe(false);
    expect(headers.has("host")).toBe(false);
  });

  it("requires a valid Auth0 session before an authenticated upstream request", async () => {
    auth0Mock.getSession.mockResolvedValue(null as never);

    await expect(quarkusFetch("/api/v1/me")).rejects.toMatchObject({
      kind: "unauthenticated",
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
});
