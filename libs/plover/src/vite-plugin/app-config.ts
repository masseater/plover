import { PURE_WRAPPERS } from "@r_masseater/plover-ui/kit-slots";
import type { UserConfig } from "vite-plus";

import { CLIENT_ENTRY, WORKER_ENTRY } from "#/app-files/index.ts";
import { CLIENT, WORKER } from "#/build-files/index.ts";
import { sourcemapPathTransformOf } from "#/check-output/index.ts";

/** @hime5 plover.build-app.runtime-flag */
const RUNTIME_FLAG = "globalThis.__ALCHEMY_RUNTIME__";

/** @internal */
export const appConfig = (config: UserConfig): UserConfig => {
  const sourcemapPathTransform = sourcemapPathTransformOf(config.root);
  return {
    appType: "custom",
    define: { [RUNTIME_FLAG]: "true" },
    build: { assetsInlineLimit: 0 },
    builder: {},
    environments: {
      [CLIENT]: {
        build: {
          manifest: true,
          sourcemap: "hidden",
          rolldownOptions: {
            input: { index: CLIENT_ENTRY },
            output: { sourcemapPathTransform, keepNames: true },
            treeshake: { manualPureFunctions: PURE_WRAPPERS },
          },
        },
      },
      [WORKER]: {
        optimizeDeps: { rolldownOptions: { transform: { define: { [RUNTIME_FLAG]: "true" } } } },
        build: {
          emitAssets: false,
          rolldownOptions: {
            input: { index: WORKER_ENTRY },
            output: { sourcemapPathTransform, strictExecutionOrder: true },
          },
        },
      },
    },
  };
};
