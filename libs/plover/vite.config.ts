import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { String as Str } from "effect";
import { defineConfig } from "vite-plus";

export default defineConfig({
  msch: {
    publish: { installSize: "230 MB" },
    fallow: {
      dynamicallyLoaded: ["src/kit-sheet/**", "src/ship-acts/broken-acts/**"],
      ignoreDependencies: ["@r_masseater/dorvelin", "@r_masseater/tarnivel"],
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
    unbundle: true,
    outputOptions: { entryFileNames: ({ name }) => `${Str.replace("src/", "")(name)}.mjs` },
    entry: {
      "remotes/index": "../plover-render/src/remotes/index.ts",
      "implementations/index": "../plover-worker/src/implementations/index.ts",
      "replay/index": "../plover-act/src/replay/index.ts",
      "serve-login/index": "../plover-worker/src/serve-login/index.ts",
      "site-config/index": "../plover-ui/src/site-config/index.ts",
    },
    deps: {
      neverBundle: [
        "#/remotes/index.ts",
        "#/implementations/index.ts",
        "#/replay/index.ts",
        "#/serve-login/index.ts",
        "#/site-config/index.ts",
        "cloudflare:workers",
        "@cloudflare/workers-types",
      ],
    },
  }),
  run: {
    tasks: {
      build: { command: "vp pack", cache: lockedCache() },
      test: {
        command: "vp test run",
        dependsOn: ["build", "@r_masseater/dorvelin#build", "@r_masseater/tarnivel#build"],
        cache: lockedCache(),
      },
    },
  },
  test: {
    isolate: false,
    include: ["src/**/*.test.ts"],
    alias: [
      {
        find: "#/remotes/index.ts",
        replacement: "@r_masseater/plover-model/doubles",
      },
    ],
  },
});
