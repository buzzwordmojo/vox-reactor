import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";

// Built into the Next demo's public/ folder, so it is served at /svelte on the
// same origin and can use the same /api/realtime-token route.
export default defineConfig({
  base: "/svelte/",
  plugins: [svelte(), tailwindcss()],
  build: {
    outDir: fileURLToPath(new URL("../demo/public/svelte", import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    proxy: { "/api": "http://localhost:3005" },
  },
});
