import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@vox-reactor/core", "@vox-reactor/react"],
  // Monorepo root, so a stray lockfile higher up isn't mistaken for it.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // The Vue, Svelte and web-component demos are static builds in public/<name>;
  // serve each one's index at /<name>.
  async rewrites() {
    return ["vue", "svelte", "element"].flatMap((name) => [
      { source: `/${name}`, destination: `/${name}/index.html` },
      { source: `/${name}/`, destination: `/${name}/index.html` },
    ]);
  },
};

export default nextConfig;
