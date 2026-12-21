import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth0 } from "./lib/server/auth/auth0";
import { proxy } from "./proxy";

vi.mock("server-only", () => ({}));
vi.mock("./lib/server/auth/auth0", () => ({
  auth0: {
    getSession: vi.fn(),
    middleware: vi.fn(),
  },
}));

const auth0Mock = vi.mocked(auth0);

describe("Next.js authentication proxy", () => {
  beforeEach(() => {
    auth0Mock.getSession.mockReset();
    auth0Mock.middleware.mockReset();
    auth0Mock.middleware.mockResolvedValue(NextResponse.next());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("redirects unauthenticated dashboard requests before rendering", async () => {
    auth0Mock.getSession.mockResolvedValue(null);

    const response = await proxy(new NextRequest("http://localhost/dashboard"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/login");
    expect(auth0Mock.getSession).toHaveBeenCalledOnce();
  });

  it("continues to protect the legacy administrative route", async () => {
    auth0Mock.getSession.mockResolvedValue(null);

    const response = await proxy(new NextRequest("http://localhost/admin"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/login");
  });

  it("protects nested administrative paths before rendering", async () => {
    auth0Mock.getSession.mockResolvedValue(null);

    const response = await proxy(
      new NextRequest("http://localhost/dashboard/championships/private"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/login");
  });

  it("protects championship creation before rendering", async () => {
    auth0Mock.getSession.mockResolvedValue(null);

    const response = await proxy(
      new NextRequest("http://localhost/championships/new"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/login");
  });

  it("does not apply the administrative guard to public routes", async () => {
    const response = await proxy(new NextRequest("http://localhost/login"));

    expect(response.status).toBe(200);
    expect(auth0Mock.getSession).not.toHaveBeenCalled();
  });
});
