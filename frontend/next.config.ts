import type { NextConfig } from "next";
import { createSecurityHeaders } from "./src/lib/http/security-headers";

const e2eRunId = (process.env.SQUADRA_E2E_RUN_ID ?? String(process.pid))
  .replace(/[^a-zA-Z0-9_-]/gu, "")
  .slice(0, 64);

const nextConfig: NextConfig = {
  allowedDevOrigins:
    process.env.SQUADRA_PERF_K6 === "true"
      ? ["host.docker.internal"]
      : undefined,
  distDir:
    process.env.SQUADRA_E2E === "true"
      ? `.next-e2e-${e2eRunId || "local"}`
      : ".next",
  output: "standalone",
  logging: {
    fetches: { fullUrl: false },
    incomingRequests: false,
    serverFunctions: false,
  },
  async headers() {
    let securePublicOrigin = false;
    try {
      securePublicOrigin =
        process.env.NODE_ENV === "production" &&
        new URL(process.env.APP_BASE_URL ?? "").protocol === "https:";
    } catch {
      securePublicOrigin = false;
    }

    return [
      {
        source: "/:path*",
        headers: createSecurityHeaders(securePublicOrigin),
      },
    ];
  },
};

export default nextConfig;
