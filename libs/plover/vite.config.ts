import { library } from "@r_masseater/msch/library";
import { LOCKED } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    publish: { installSize: "400 MB" },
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
        "@r_masseater/dorvelin",
        "@r_masseater/tarnivel",
      ],
    },
    dependencies: {
      "Browsers are auto-instrumented only by the official OpenTelemetry Browser SDK": {
        use: ["instrumentation"],
      },
      "alchemy bundles Workers without Vite, so workerStarts runs each bundle in Miniflare to catch a Worker that throws while loading before it is deployed":
        { dependencies: ["miniflare"] },
    },
    devDependencies: {
      "The optional peers of the browser SDK are installed here to build and test the package itself":
        {
          use: ["instrumentation"],
        },
      "Tests run each built Worker in Miniflare before it is deployed, so the package installs it to test itself":
        { dependencies: ["miniflare"] },
    },
  },
  pack: await library({
    directory: import.meta.dirname,
    entry: {
      "remotes/index": "../plover-render/src/remotes/index.ts",
      "implementations/index": "../plover-worker/src/implementations/index.ts",
    },
    deps: {
      neverBundle: ["#/remotes/index.ts", "#/implementations/index.ts", "cloudflare:workers"],
    },
  }),
  run: {
    tasks: {
      build: { command: "vp pack", cache: LOCKED },
      test: { command: "vp test run", cache: LOCKED },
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
        replacement: "@r_masseater/plover-model/doubles/index.ts",
      },
    ],
  },
});
