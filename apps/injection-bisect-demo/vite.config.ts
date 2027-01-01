import { pathSiteConfig } from "@r_masseater/cloudflare-site/path-site-config";
import { defaultClientConditions, defineConfig, mergeConfig } from "vite-plus";

import { BASE_PATH, TITLE, messages } from "./src/config/index.ts";
import { textFormats } from "./src/vite/index.ts";

export default mergeConfig(
  pathSiteConfig({
    basePath: BASE_PATH,
    name: TITLE,
    indexed: true,
    routes: ["/", "/why"],
    card: { description: messages.text("description"), face: "sans" },
  }),
  defineConfig({
    msch: {
      devDependencies: {
        "workers-otel lists the OpenTelemetry API as a peer": { use: ["instrumentation"] },
      },
    },
    plugins: [textFormats()],
    environments: { client: { resolve: { conditions: ["worker", ...defaultClientConditions] } } },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: "refractor", test: "node_modules/refractor" }] },
        },
      },
    },
  }),
);
