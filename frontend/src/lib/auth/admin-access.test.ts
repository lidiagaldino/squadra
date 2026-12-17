import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAdminAccess } from "./admin-access";
import { auth0 } from "./auth0";

vi.mock("server-only", () => ({}));
vi.mock("./auth0", () => ({
  auth0: {
    getAccessToken: vi.fn(),
    getSession: vi.fn(),
  },
}));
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
}));

const fetchMock = vi.fn<typeof fetch>();
const auth0Mock = vi.mocked(auth0);
const testSession = {
  user: { sub: "private-subject" },
  tokenSet: {
    accessToken: "server-only-access-token",
    expiresAt: 1_900_000_000,
    audience: "https://api.squadra.example",
  },
  internal: { sid: "test-session", createdAt: 1_700_000_000 },
};
const currentUser = {
  id: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
  email: "organizer@example.com",
  displayName: "Ana Organizadora",
  createdAt: "2026-01-01T00:00:00Z",
};

describe("getAdminAccess", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    auth0Mock.getAccessToken.mockReset();
    auth0Mock.getSession.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SQUADRA_API_URL", "http://api.internal:9000");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function authenticate() {
    auth0Mock.getSession.mockResolvedValue(testSession);
    auth0Mock.getAccessToken.mockResolvedValue({
      token: "server-only-access-token",
      expiresAt: 1_900_000_000,
    });
  }

  function provisionAndCurrentUser(payload: unknown = currentUser) {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
  }

  it("does not call Quarkus when the Auth0 session is absent", async () => {
    auth0Mock.getSession.mockResolvedValue(null);

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "unauthenticated",
    });
    expect(auth0Mock.getAccessToken).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("provisions and retrieves the current user with server-only token and trace context", async () => {
    authenticate();
    provisionAndCurrentUser();

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "authenticated",
      profile: {
        localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
        displayName: "Ana Organizadora",
        email: "organizer@example.com",
      },
    });

    const [provisionUrl, provisionRequest] = fetchMock.mock.calls[0] ?? [];
    expect((provisionUrl as URL).href).toBe(
      "http://api.internal:9000/api/v1/me/provision",
    );
    expect(provisionRequest?.method).toBe("POST");
    expect(provisionRequest?.body).toBeUndefined();
    expect(provisionRequest?.cache).toBe("no-store");
    expect(provisionRequest?.signal).toBeInstanceOf(AbortSignal);
    expect(provisionRequest?.headers).toMatchObject({
      Accept: "application/json",
      Authorization: "Bearer server-only-access-token",
      traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    });

    const [currentUserUrl, currentUserRequest] = fetchMock.mock.calls[1] ?? [];
    expect((currentUserUrl as URL).href).toBe(
      "http://api.internal:9000/api/v1/me",
    );
    expect(currentUserRequest?.method).toBe("GET");
    expect(currentUserRequest?.cache).toBe("no-store");
    expect(currentUserRequest?.headers).toMatchObject({
      Authorization: "Bearer server-only-access-token",
      traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    });
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain(
      "http://api.internal:9000/api/v1/auth/check",
    );
  });

  it("requires a fresh login when the provisioning endpoint rejects the access token", async () => {
    authenticate();
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "unauthenticated",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("returns unavailable when provisioning fails without exposing backend details", async () => {
    authenticate();
    fetchMock.mockResolvedValue(
      new Response("secret database detail", { status: 503 }),
    );

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });

  it("requires a fresh login when the current-user endpoint rejects the token", async () => {
    authenticate();
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "unauthenticated",
    });
  });

  it("returns unavailable if identity retrieval finds no provisioned user", async () => {
    authenticate();
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });

  it("returns unavailable when the current-user payload has an invalid contract", async () => {
    authenticate();
    provisionAndCurrentUser({ sub: "private-subject" });

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });

  it("uses a neutral profile when optional identity claims are missing", async () => {
    authenticate();
    provisionAndCurrentUser({
      id: currentUser.id,
      email: null,
      displayName: null,
      createdAt: currentUser.createdAt,
    });

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "authenticated",
      profile: {
        localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
        displayName: "Organizadora",
        email: null,
      },
    });
  });

  it("uses optional Auth0 session profile claims only when the local profile is empty", async () => {
    authenticate();
    auth0Mock.getSession.mockResolvedValue({
      ...testSession,
      user: {
        sub: "private-subject",
        name: "Marina Silva",
        email: "m@example.com",
      },
    });
    provisionAndCurrentUser({
      ...currentUser,
      email: null,
      displayName: null,
    });

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "authenticated",
      profile: {
        localUserId: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
        displayName: "Marina Silva",
        email: "m@example.com",
      },
    });
  });

  it("treats an unavailable Auth0 access token as unauthenticated", async () => {
    auth0Mock.getSession.mockResolvedValue(testSession);
    auth0Mock.getAccessToken.mockRejectedValue(
      new Error("private token error"),
    );

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "unauthenticated",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not return transport or token details when a request fails", async () => {
    authenticate();
    fetchMock.mockRejectedValue(new Error("secret transport detail"));

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });
});
