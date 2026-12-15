import { fileURLToPath } from "node:url";

import { lapse } from "@r_masseater/workers-otel/lapse";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    fallow: {
      ignoreDependencies: [
        "@fontsource-variable/noto-sans-jp",
        "@fontsource-variable/roboto-flex",
        "@fontsource/biz-udpgothic",
        "@fontsource/dela-gothic-one",
        "@fontsource/dotgothic16",
        "@fontsource/ibm-plex-mono",
        "@fontsource/m-plus-rounded-1c",
        "@fontsource/shippori-mincho-b1",
        "@fontsource/zen-kaku-gothic-new",
      ],
    },
    dependencies: {
      "Browsers are auto-instrumented only by the official OpenTelemetry Browser SDK": {
        use: ["instrumentation"],
      },
      "alchemy bundles Workers without Vite, so workerStarts runs each bundle in Miniflare to catch a Worker that throws while loading before it is deployed":
        { dependencies: ["miniflare"] },
    },
  },
  run: {
    tasks: {
      verify: { command: [], dependsOn: ["browser-imports"] },
      "browser-imports": { command: "node bin/check-browser-imports.ts", cache: false },
    },
  },
  test: {
    isolate: false,
    include: ["src/**/*.test.ts"],
    alias: [
      {
        find: "#/remotes/index.ts",
        replacement: fileURLToPath(new URL("./src/doubles/index.ts", import.meta.url)),
      },
      {
        find: "cloudflare:workers",
        replacement: fileURLToPath(new URL("./src/doubles/workers-env.double.ts", import.meta.url)),
      },
    ],
  },
  plugins: [lapse()],
});
