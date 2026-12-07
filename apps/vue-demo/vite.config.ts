import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

// Built into the Next demo's public/ folder, so it is served at /vue on the
// same origin and can use the same /api/realtime-token route.
export default defineConfig({
  base: "/vue/",
  plugins: [vue(), tailwindcss()],
  build: {
    outDir: fileURLToPath(new URL("../demo/public/vue", import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    // `bun run dev` here proxies the API to the Next demo on :3005
    proxy: { "/api": "http://localhost:3005" },
  },
});
