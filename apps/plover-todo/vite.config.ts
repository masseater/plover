import { plover } from "@r_masseater/plover/vite";
import { otlp } from "@r_masseater/workers-otel/vitest-otlp";
import { defineConfig } from "vite-plus";

import { SITE_NAME } from "./src/site-name.ts";
import { theme } from "./src/theme.ts";

export default defineConfig({
  msch: {
    devDependencies: {
      "ビルドした Worker を Miniflare で動かしてテストする": {
        dependencies: ["miniflare"],
      },
    },
  },
  plugins: [plover({ name: SITE_NAME, theme, visibility: "owner" }), otlp()],
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/vitest.setup.ts"],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
