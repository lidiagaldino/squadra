import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.SQUADRA_E2E === "true" ? ".next-e2e" : ".next",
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
