import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  presets: { "published-library": { installSize: "120 MB" } },
  pack: await library({ directory: import.meta.dirname, platform: "browser", unbundle: true }),
  run: {
    tasks: {
      test: { command: "vp test run", cache: lockedCache() },
      build: { command: "vp pack", cache: lockedCache() },
    },
  },
  test: { include: ["src/**/*.test.ts"] },
});
