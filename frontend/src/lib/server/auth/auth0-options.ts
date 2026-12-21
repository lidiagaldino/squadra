import "server-only";

export function createAuth0Options(
  apiAudience = process.env.SQUADRA_API_AUDIENCE,
  isProduction = process.env.NODE_ENV === "production",
) {
  const testIssuer = process.env.SQUADRA_E2E_OIDC_ISSUER;
  const e2eEnabled = process.env.SQUADRA_E2E === "true";

  if (testIssuer && !e2eEnabled) {
    throw new Error("The disposable OIDC issuer is only allowed in E2E mode.");
  }

  if (e2eEnabled && isProduction) {
    throw new Error(
      "E2E authentication configuration is forbidden in production.",
    );
  }

  if (e2eEnabled) {
    if (!testIssuer) {
      throw new Error("E2E mode requires its disposable OIDC issuer.");
    }

    const issuer = new URL(testIssuer);
    if (
      issuer.protocol !== "http:" ||
      issuer.hostname !== "localhost" ||
      issuer.pathname.replace(/\/$/, "") !== "/realms/squadra-e2e" ||
      issuer.search ||
      issuer.hash
    ) {
      throw new Error("E2E OIDC must use the local disposable test realm.");
    }
  }

  const sessionDuration = Number(
    process.env.SQUADRA_E2E_SESSION_DURATION_SECONDS ?? "60",
  );
  if (
    e2eEnabled &&
    (!Number.isSafeInteger(sessionDuration) ||
      sessionDuration < 5 ||
      sessionDuration > 60)
  ) {
    throw new Error("E2E session duration must be between 5 and 60 seconds.");
  }

  return {
    ...(testIssuer ? { domain: testIssuer, allowInsecureRequests: true } : {}),
    enableAccessTokenEndpoint: false,
    authorizationParameters: {
      audience: apiAudience,
      scope: e2eEnabled ? "openid" : "openid offline_access",
    },
    signInReturnToPath: "/dashboard",
    session: {
      ...(e2eEnabled
        ? {
            rolling: false,
            absoluteDuration: sessionDuration,
            inactivityDuration: sessionDuration,
          }
        : {}),
      cookie: {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax" as const,
        path: "/",
      },
    },
    transactionCookie: {
      secure: isProduction,
      sameSite: "lax" as const,
      path: "/",
    },
  };
}

export const auth0Options = createAuth0Options();
