import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth0 } from "@/lib/auth/auth0";
import { EMPTY_CHAMPIONSHIP_FORM } from "./action-types";
import { createChampionshipAction } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/auth0", () => ({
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
}));

const auth0Mock = vi.mocked(auth0);
const fetchMock = vi.fn<typeof fetch>();
const currentUserSession = { user: { sub: "opaque-subject" } };
const success = {
  id: "73a5cf2c-cf06-47e1-9f91-a5fdb4a59b04",
  name: "City Cup",
  description: null,
  startDate: null,
  endDate: null,
  location: null,
  timeZone: "America/Sao_Paulo",
  status: "DRAFT",
  isPublished: false,
  createdAt: "2026-12-16T12:00:00Z",
  updatedAt: "2026-12-16T12:00:00Z",
};

describe("server-side championship creation action", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    auth0Mock.getSession.mockReset();
    auth0Mock.getAccessToken.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SQUADRA_API_URL", "http://quarkus.internal:8081");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function form(values: Record<string, string>) {
    const data = new FormData();
    for (const [field, value] of Object.entries(values)) data.set(field, value);
    return data;
  }

  function authenticate() {
    auth0Mock.getSession.mockResolvedValue(currentUserSession as never);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-secret-token",
    } as never);
  }

  it("validates before contacting authentication or the backend", async () => {
    const state = await createChampionshipAction(
      { kind: "idle", values: EMPTY_CHAMPIONSHIP_FORM },
      form({ name: " " }),
    );

    expect(state.kind).toBe("invalid");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(auth0Mock.getSession).not.toHaveBeenCalled();
  });

  it("provisions identity and posts only approved fields from the server with trace context", async () => {
    authenticate();
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(success), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const state = await createChampionshipAction(
      { kind: "idle", values: EMPTY_CHAMPIONSHIP_FORM },
      form({ name: " City Cup ", timeZone: "America/Sao_Paulo" }),
    );

    expect(state).toEqual({ kind: "created", championship: success });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "http://quarkus.internal:8081/api/v1/me/provision",
    );
    const [url, options] = fetchMock.mock.calls[1] ?? [];
    expect(String(url)).toBe(
      "http://quarkus.internal:8081/api/v1/championships",
    );
    expect(options?.method).toBe("POST");
    expect(options?.cache).toBe("no-store");
    expect(options?.headers).toMatchObject({
      Authorization: "Bearer server-secret-token",
      traceparent: expect.any(String),
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      name: "City Cup",
      description: null,
      startDate: null,
      endDate: null,
      location: null,
      timeZone: "America/Sao_Paulo",
    });
    expect(String(options?.body)).not.toMatch(
      /owner|role|status|publish|issuer|subject/i,
    );
    expect(JSON.stringify(state)).not.toContain("server-secret-token");
  });

  it("returns contextual errors without exposing backend response text", async () => {
    authenticate();
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response("database secret", { status: 400 }));

    const state = await createChampionshipAction(
      { kind: "idle", values: EMPTY_CHAMPIONSHIP_FORM },
      form({ name: "City Cup" }),
    );

    expect(state.kind).toBe("error");
    expect(JSON.stringify(state)).not.toContain("database secret");
    expect(JSON.stringify(state)).toContain("Revise os campos");
  });
});
