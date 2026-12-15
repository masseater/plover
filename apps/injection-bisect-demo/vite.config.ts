import { pathSiteConfig } from "@masseater.dev/cloudflare-account/run-tasks";
import { lapse } from "@r_masseater/workers-otel/lapse";
import { defaultClientConditions, defineConfig, mergeConfig } from "vite-plus";

import { BASE_PATH, TITLE, messages } from "./src/config/index.ts";
import { textFormats } from "./src/vite/index.ts";

export default mergeConfig(
  pathSiteConfig({
    basePath: BASE_PATH,
    card: { name: TITLE, description: messages.text("description"), face: "sans" },
  }),
  defineConfig({
    plugins: [lapse(), textFormats()],
    environments: { client: { resolve: { conditions: ["worker", ...defaultClientConditions] } } },
    build: {
      rolldownOptions: {
        output: {
          advancedChunks: { groups: [{ name: "refractor", test: "node_modules/refractor" }] },
        },
      },
    },
  }),
);
