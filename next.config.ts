import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local verification builds can set NEXT_DIST_DIR (e.g. .next-local) so the
  // tracked cPanel deploy bundle in .next/ is never overwritten by accident.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    cpus: 1,
    workerThreads: false,
    // Team workspace files are capped at 10 MB (app/actions/team-workspace.ts);
    // the default 1 MB Server Action body limit would reject them.
    serverActions: {
      bodySizeLimit: "11mb",
    },
  },
};

export default nextConfig;
