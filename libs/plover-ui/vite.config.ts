import { LOCKED } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  run: { tasks: { test: { command: "vp test run", cache: LOCKED } } },
  test: {
    isolate: false,
    include: ["src/**/*.test.ts"],
  },
});
