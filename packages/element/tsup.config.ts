import { defineConfig } from "tsup";

export default defineConfig([
  // Module build for bundlers: import { VoxMicElement, defineVoxMic } from "@vox-reactor/element"
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    clean: true,
    treeshake: true,
  },
  // One-file script tag build: <script src="vox-mic.js"></script> registers <vox-mic>
  {
    entry: { "vox-mic": "src/define.ts" },
    format: ["iife"],
    globalName: "VoxReactor",
    minify: true,
    noExternal: [/.*/],
    outExtension: () => ({ js: ".global.js" }),
  },
]);
