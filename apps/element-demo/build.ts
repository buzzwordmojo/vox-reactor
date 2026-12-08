// A plain static page plus the one-file <vox-mic> script: no bundler, no framework.
// Copied into the Next demo's public/ folder so it is served at /element.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const out = here("../demo/public/element/");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(here("index.html"), out + "index.html");
cpSync(here("../../packages/element/dist/vox-mic.global.js"), out + "vox-mic.js");
console.log("element demo → apps/demo/public/element");
