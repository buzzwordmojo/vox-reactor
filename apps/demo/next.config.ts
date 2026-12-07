import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@vox-reactor/core", "@vox-reactor/react"],
  // Monorepo root, so a stray lockfile higher up isn't mistaken for it.
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
