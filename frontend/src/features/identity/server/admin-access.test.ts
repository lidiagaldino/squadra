import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth0 } from "@/lib/server/auth/auth0";
import { quarkusFetch } from "@/lib/server/quarkus-client";
import { getAdminAccess } from "./admin-access";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth/auth0", () => ({
  auth0: { getSession: vi.fn() },
}));
vi.mock("@/lib/server/quarkus-client", () => ({
  quarkusFetch: vi.fn(),
}));

const auth0Mock = vi.mocked(auth0);
const quarkusFetchMock = vi.mocked(quarkusFetch);
const currentUser = {
  id: "7e757c2e-fd08-42a5-810c-6d35c6e1a7cf",
  email: "organizer@example.com",
  displayName: "Ana Organizadora",
  createdAt: "2026-01-01T00:00:00Z",
};

describe("getAdminAccess", () => {
  beforeEach(() => {
    auth0Mock.getSession.mockReset();
    quarkusFetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function authenticate() {
    auth0Mock.getSession.mockResolvedValue({
      user: { sub: "opaque-subject" },
    } as never);
  }

  function provisionAndCurrentUser(payload: unknown = currentUser) {
    quarkusFetchMock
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
    expect(quarkusFetchMock).not.toHaveBeenCalled();
  });

  it("provisions and retrieves the current user through the server transport", async () => {
    authenticate();
    provisionAndCurrentUser();

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "authenticated",
      profile: {
        localUserId: currentUser.id,
        displayName: currentUser.displayName,
        email: currentUser.email,
      },
    });

    expect(quarkusFetchMock.mock.calls).toEqual([
      ["/api/v1/me/provision", { method: "POST", timeoutMs: 5_000 }],
      ["/api/v1/me", { timeoutMs: 5_000 }],
    ]);
  });

  it("requires a fresh login when the provisioning endpoint rejects the access token", async () => {
    authenticate();
    quarkusFetchMock.mockResolvedValue(new Response(null, { status: 401 }));

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "unauthenticated",
    });
    expect(quarkusFetchMock).toHaveBeenCalledOnce();
  });

  it("returns unavailable when provisioning fails without exposing backend details", async () => {
    authenticate();
    quarkusFetchMock.mockResolvedValue(
      new Response("secret database detail", { status: 503 }),
    );

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });

  it("requires a fresh login when the current-user endpoint rejects the token", async () => {
    authenticate();
    quarkusFetchMock
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    await expect(getAdminAccess()).resolves.toEqual({
      kind: "unauthenticated",
    });
  });

  it("returns unavailable if identity retrieval finds no provisioned user", async () => {
    authenticate();
    quarkusFetchMock
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });

  it("returns unavailable when the current-user payload has an invalid contract", async () => {
    authenticate();
    provisionAndCurrentUser({ sub: "opaque-subject" });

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
        localUserId: currentUser.id,
        displayName: "Organizadora",
        email: null,
      },
    });
  });

  it("uses optional Auth0 session profile claims only when the local profile is empty", async () => {
    auth0Mock.getSession.mockResolvedValue({
      user: {
        sub: "opaque-subject",
        name: "Marina Silva",
        email: "m@example.com",
      },
    } as never);
    provisionAndCurrentUser({
      ...currentUser,
      email: null,
      displayName: null,
    });

    await expect(getAdminAccess()).resolves.toMatchObject({
      kind: "authenticated",
      profile: {
        localUserId: currentUser.id,
        displayName: "Marina Silva",
        email: "m@example.com",
      },
    });
  });

  it("does not return transport details when the shared request fails", async () => {
    authenticate();
    quarkusFetchMock.mockRejectedValue(new Error("secret transport detail"));

    await expect(getAdminAccess()).resolves.toEqual({ kind: "unavailable" });
  });
});
