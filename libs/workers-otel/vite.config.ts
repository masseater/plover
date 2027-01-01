import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

import { lapse, withOtelEnv } from "./src/lapse.ts";
import { otlp } from "./src/vitest-otlp.ts";

export default withOtelEnv(
  defineConfig({
    msch: {
      oracles: true,
      publish: { installSize: "0 B" },
      devDependencies: {
        "Workers のスパンは Miniflare で Worker を動かしてテストする": {
          dependencies: ["miniflare"],
        },
      },
    },
    run: {
      tasks: {
        test: { command: "vp test run", cache: lockedCache() },
        build: { command: "vp pack", cache: lockedCache() },
        generate: { command: "buf generate", cache: false },
        verify: { command: [], dependsOn: ["build"] },
      },
    },
    pack: await library({
      directory: import.meta.dirname,
      hash: "content",
      groups: [
        { subpaths: ["./vitest-otlp/tail-worker"], platform: "neutral" },
        {
          subpaths: ["./analytics-engine", "./app-name", "./workers-tracing/*"],
          platform: "neutral",
          deps: {
            neverBundle: [
              /^(?:cloudflare:|node:|alchemy|@alchemy\.run\/|@effect\/platform-node-shared)/u,
            ],
          },
        },
      ],
    }),
    test: {
      isolate: false,
      testTimeout: 60_000,
      projects: [
        {
          extends: true,
          plugins: [otlp(), lapse()],
          test: { name: "node", include: ["src/**/*.test.ts"] },
        },
      ],
    },
  }),
);
