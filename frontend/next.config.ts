import type { NextConfig } from "next";

const e2eRunId = (process.env.SQUADRA_E2E_RUN_ID ?? String(process.pid))
  .replace(/[^a-zA-Z0-9_-]/gu, "")
  .slice(0, 64);

const nextConfig: NextConfig = {
  distDir:
    process.env.SQUADRA_E2E === "true"
      ? `.next-e2e-${e2eRunId || "local"}`
      : ".next",
  output: "standalone",
  logging: {
    fetches: { fullUrl: false },
    incomingRequests: {
      ignore: [/^\/auth\/callback(?:\?|$)/],
    },
    serverFunctions: false,
  },
};

export default nextConfig;
