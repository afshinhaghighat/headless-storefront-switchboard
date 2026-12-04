import type { NextConfig } from "next";

/**
 * Static export so the whole storefront (fixtures included) runs on GitHub
 * Pages. Set PAGES_BASE_PATH=/headless-storefront-switchboard when building
 * for a project site; local builds and tests serve from the root.
 */
const basePath = process.env.PAGES_BASE_PATH ?? "";

const config: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  reactStrictMode: true,
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    // msw/browser has no Node export; give the server build a stub.
    resolveAlias: {
      "msw/browser": { browser: "./node_modules/msw/lib/browser/index.js", default: "./src/mocks/msw-browser-stub.ts" },
    },
  },
};

export default config;
