import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  webpack: (config) => {
    // The Campus Gate loads a trimmed three.js (components/landing/gate/three-lite.ts): fiber imports
    // the whole namespace, which would otherwise ship all of three.js (docs/v3/ARCHITECTURE.md §5.1).
    config.resolve.alias = { ...config.resolve.alias, three$: path.resolve(process.cwd(), "components/landing/gate/three-lite.ts") };
    return config;
  },
};

export default nextConfig;
