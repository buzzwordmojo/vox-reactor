import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@vox-reactor/core", "@vox-reactor/react"],
  // Monorepo root, so a stray lockfile higher up isn't mistaken for it.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // The Vue demo is a static Vite build in public/vue; serve its index at /vue.
  async rewrites() {
    return [
      { source: "/vue", destination: "/vue/index.html" },
      { source: "/vue/", destination: "/vue/index.html" },
    ];
  },
};

export default nextConfig;
