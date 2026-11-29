import { fileURLToPath } from "node:url";

import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    dependencies: {
      "Browsers are auto-instrumented only by the official OpenTelemetry Browser SDK": {
        use: ["instrumentation"],
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    alias: [
      {
        find: /^#\/shared\/remotes\/index\.ts$/u,
        replacement: fileURLToPath(new URL("./src/shared/doubles/index.ts", import.meta.url)),
      },
    ],
  },
});
