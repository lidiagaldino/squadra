import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuth0Options } from "./auth0-options";

vi.mock("server-only", () => ({}));

describe("Auth0 server configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps tokens server-side and protects the session cookie", () => {
    const options = createAuth0Options(undefined, true);

    expect(options.enableAccessTokenEndpoint).toBe(false);
    expect(options.session.cookie).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
    expect(options.transactionCookie).toEqual({
      secure: true,
      sameSite: "lax",
      path: "/",
    });
    expect(options.signInReturnToPath).toBe("/dashboard");
  });

  it("keeps production cookies secure with the local HTTP origin", () => {
    vi.stubEnv("APP_BASE_URL", "http://localhost:3000");

    const options = createAuth0Options(undefined, true);

    expect(options.session.cookie.secure).toBe(true);
    expect(options.transactionCookie.secure).toBe(true);
  });

  it("uses the configured API audience and requests no profile claims", () => {
    const options = createAuth0Options("https://api.squadra.example", false);

    expect(options.authorizationParameters).toEqual({
      audience: "https://api.squadra.example",
      scope: "openid offline_access",
    });
  });

  it("accepts only the dedicated local OIDC provider in non-production E2E mode", () => {
    vi.stubEnv("SQUADRA_E2E", "true");
    vi.stubEnv(
      "SQUADRA_E2E_OIDC_ISSUER",
      "http://localhost:8180/realms/squadra-e2e",
    );
    vi.stubEnv("SQUADRA_E2E_SESSION_DURATION_SECONDS", "10");

    const options = createAuth0Options("https://api.squadra.test", false);

    expect(options).toMatchObject({
      domain: "http://localhost:8180/realms/squadra-e2e",
      allowInsecureRequests: true,
      authorizationParameters: { scope: "openid" },
      session: { rolling: false, absoluteDuration: 10, inactivityDuration: 10 },
    });
  });

  it("rejects E2E OIDC configuration in production", () => {
    vi.stubEnv("SQUADRA_E2E", "true");
    vi.stubEnv(
      "SQUADRA_E2E_OIDC_ISSUER",
      "http://localhost:8180/realms/squadra-e2e",
    );

    expect(() => createAuth0Options(undefined, true)).toThrow(
      "E2E authentication configuration is forbidden in production.",
    );
  });

  it("rejects external disposable issuer URLs", () => {
    vi.stubEnv("SQUADRA_E2E", "true");
    vi.stubEnv("SQUADRA_E2E_OIDC_ISSUER", "https://tenant.auth0.com/");

    expect(() => createAuth0Options(undefined, false)).toThrow(
      "E2E OIDC must use the local disposable test realm.",
    );
  });
});
