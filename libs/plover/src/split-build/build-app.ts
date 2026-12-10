import { Effect, MutableRef, Option, Path } from "effect";
import type { BuildEnvironment, ViteBuilder } from "vite-plus";

import { BuildError } from "./build-error.ts";
import { runTraced } from "./load-sources.ts";
import { takeTemplate } from "./page-template.ts";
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
        const template = yield* takeTemplate(builder);
        MutableRef.set(built, Option.some(template));
        yield* Effect.promise(() => builder.build(worker));
        const { root, base } = worker.config;
        yield* staticOutput({
          root,
          base,
          worker: path.resolve(root, worker.config.build.outDir, WORKER_FILE),
          client: path.resolve(client.config.root, client.config.build.outDir),
        });
      }),
    );
