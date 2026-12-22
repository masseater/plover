import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  run: { tasks: { test: { command: "vp test run", cache: lockedCache() } } },
  test: {
    isolate: false,
    include: ["src/**/*.test.ts"],
    alias: [
      { find: "#/remotes/index.ts", replacement: "@r_masseater/plover-model/doubles/index.ts" },
    ],
  },
});
