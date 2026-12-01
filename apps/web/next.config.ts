import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@marketmap/domain", "@marketmap/contracts"],
  experimental: {
    staleTimes: { dynamic: 0, static: 30 },
  },
  agentRules: false,
};

export default nextConfig;
