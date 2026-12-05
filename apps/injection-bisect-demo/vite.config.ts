import { effectUiSiteConfig } from "@masseater.dev/start-site/vite";
import { lapse } from "@r_masseater/masseater-utils/lapse";
import { LOCKED } from "@r_masseater/msch/locked-inputs";
import { mergeConfig } from "vite-plus";

import { BASE_PATH } from "./src/shared/config/base-path.ts";
import { SEARCH_INDEX_ORIGIN } from "./src/shared/config/search.ts";

export default mergeConfig(
  effectUiSiteConfig({
    locked: LOCKED.input,
    assetHeaderArgs: "--client-compute",
    basePath: BASE_PATH,
    searchIndexOrigin: SEARCH_INDEX_ORIGIN,
    entry: "/src/app/entry.server.ts",
  }),
  {
    run: { tasks: { verify: { command: [], dependsOn: ["build"] } } },
    plugins: [lapse()],
    test: { isolate: true },
  },
);
