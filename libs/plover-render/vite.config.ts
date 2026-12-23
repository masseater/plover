import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    dependencies: {
      "Browsers are auto-instrumented only by the official OpenTelemetry Browser SDK": {
        use: ["instrumentation"],
      },
    },
    devDependencies: {
      "The optional peers of the browser SDK are installed here to build and test the package itself":
        {
          use: ["instrumentation"],
        },
    },
  },
  run: { tasks: { test: { command: "vp test run", cache: lockedCache() } } },
  test: {
    isolate: false,
    include: ["src/**/*.test.ts"],
    alias: [
      { find: "#/remotes/index.ts", replacement: "@r_masseater/plover-model/doubles/index.ts" },
    ],
  },
});
