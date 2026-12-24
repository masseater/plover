import { Effect, MutableRef, Option, Path } from "effect";
import type { BuildEnvironment, UserConfig, ViteBuilder } from "vite-plus";

import { CLIENT_ENTRY, WORKER_ENTRY } from "./app-files.ts";
import { BuildError } from "./build-error.ts";
import { mapsHidden } from "./hidden-maps.ts";
import { runTraced } from "./load-sources.ts";
import { takeTemplate } from "./page-template.ts";
import { sourcemapPathTransformOf } from "./source-map-paths.ts";
import { stackChecked } from "./stack-settings.ts";
import { staticOutput } from "./static-output.ts";

/** @hime5 plover.build-app.worker-file */
const WORKER_FILE = "index.js";

/**
 * @hime5 plover.build-app.worker
 * @internal
 */
export const WORKER = "ssr";

/**
 * @hime5 plover.build-app.client
 * @internal
 */
export const CLIENT = "client";

/** @hime5 plover.build-app.runtime-flag */
const RUNTIME_FLAG = "globalThis.__ALCHEMY_RUNTIME__";

/** @hime5 plover.build-app.pure-wrappers */
const PURE_WRAPPERS = ["kitComponent", "kitElement"];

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

const environmentOf = (
  builder: ViteBuilder,
  name: string,
): Effect.Effect<BuildEnvironment, BuildError> =>
  Effect.fromNullishOr(builder.environments[name]).pipe(
    Effect.mapError(() => BuildError.make({ message: `plover needs the ${name} environment.` })),
  );

/** @internal */
export const buildBoth =
  (built: MutableRef.MutableRef<Option.Option<string>>) =>
  (builder: ViteBuilder): Promise<void> =>
    runTraced(
      "plover.build",
      Effect.gen(function* build() {
        const path = yield* Path.Path;
        const worker = yield* environmentOf(builder, WORKER);
        const client = yield* environmentOf(builder, CLIENT);
        yield* stackChecked(worker.config.root);
        const { template, screens } = yield* takeTemplate(builder);
        MutableRef.set(built, Option.some(template));
        yield* Effect.promise(() => builder.build(worker));
        const { root, base } = worker.config;
        const output = {
          root,
          base,
          screens,
          worker: path.resolve(root, worker.config.build.outDir, WORKER_FILE),
          client: path.resolve(client.config.root, client.config.build.outDir),
        };
        yield* mapsHidden(output.client).pipe(
          Effect.andThen(staticOutput(output, builder.config.plugins)),
        );
      }),
    );
