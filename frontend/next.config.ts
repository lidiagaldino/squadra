import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
