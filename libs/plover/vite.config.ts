import { library } from "@r_masseater/msch/library";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { String as Str } from "effect";
import { defineConfig } from "vite-plus";

export default defineConfig({
  presets: { "published-library": { installSize: "230 MB" } },
  pack: await library({
    directory: import.meta.dirname,
    unbundle: true,
    copy: [{ from: "src/kit-sheet", to: "dist" }],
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
