import { pathSiteConfig } from "@masseater.dev/cloudflare-account/run-tasks";
import { lapse } from "@r_masseater/masseater-utils/lapse";
import { defineConfig, mergeConfig } from "vite-plus";

import { BASE_PATH } from "./src/shared/config/base-path.ts";
import { COPY } from "./src/shared/config/copy.ts";

export default mergeConfig(
  pathSiteConfig({
    basePath: BASE_PATH,
    card: { name: COPY.title, description: COPY.description, face: "sans" },
  }),
  defineConfig({ test: { isolate: true }, plugins: [lapse()] }),
);
