import { flow, Effect, MutableRef, Option, Path } from "effect";
import type { BuildEnvironment, ViteBuilder } from "vite-plus";

import { BuildError } from "#/build-error/index.ts";
import { CLIENT, WORKER } from "#/build-files/index.ts";
import { mapsHidden } from "#/check-output/index.ts";
import { lintChecked } from "#/check-source/index.ts";
import { buildTelemetry, run } from "#/run-build/index.ts";
import { takeTemplate } from "#/write-modules/index.ts";
import type { BuiltPages } from "#/write-modules/index.ts";

import { stackChecked } from "./stack-settings.ts";
import { staticOutput } from "./static-output.ts";
import type { Chosen } from "./static-output.ts";

/** @hime5 plover.build-app.worker-file */
const WORKER_FILE = "index.js";

const environmentOf = (
  builder: ViteBuilder,
  name: string,
): Effect.Effect<BuildEnvironment, BuildError> =>
  Effect.fromNullishOr(builder.environments[name]).pipe(
    Effect.mapError(() => BuildError.make({ message: `plover needs the ${name} environment.` })),
  );

/** @internal */
export const buildBoth = (
  built: MutableRef.MutableRef<Option.Option<BuiltPages>>,
  chosen: Chosen,
): ((builder: ViteBuilder) => Promise<void>) =>
  flow(
    Effect.fnUntraced(function* build(builder: ViteBuilder) {
      const path = yield* Path.Path;
      const worker = yield* environmentOf(builder, WORKER);
      const client = yield* environmentOf(builder, CLIENT);
      yield* lintChecked(worker.config.root).pipe(Effect.andThen(stackChecked(worker.config.root)));
      const { screens, ...pages } = yield* takeTemplate(builder, chosen.declared);
      MutableRef.set(built, Option.some(pages));
      yield* Effect.promise(() => builder.build(worker));
      const { root, base } = worker.config;
      const output = {
        root,
        base,
        screens,
        worker: path.resolve(root, worker.config.build.outDir, WORKER_FILE),
        client: path.resolve(client.config.root, client.config.build.outDir),
        ...chosen,
      };
      yield* mapsHidden(output.client).pipe(
        Effect.andThen(staticOutput(output, builder.config.plugins)),
      );
    }),
    Effect.withSpan("plover.build"),
    Effect.provide(buildTelemetry),
    (building) => run(building),
  );
