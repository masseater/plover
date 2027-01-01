import { Array as Arr, Effect, FileSystem, Path, Schema } from "effect";
import type { PlatformError } from "effect";

import type { BuildError } from "#/build-error/index.ts";
import type { Files } from "#/build-files/index.ts";
import { appConfigIn, declaredBy } from "#/declare-site/index.ts";
import { nodeServices } from "#/node-services.ts";
import { builtApp, graphIn } from "#/serve-built-app/index.ts";
import { appTheme } from "#/style-theme/index.ts";

import { stillPages } from "./app-pages.ts";
import { copiedApp } from "./app-sheet.ts";
import { builtTuner } from "./tuner-pages.ts";
import type { TunerBuildFailed } from "./tuner-pages.ts";

/** @hime5 plover.tune-theme.seed */
const SEED = 1;

/** @hime5 plover.tune-theme.out-folder */
const OUT_FOLDER = ["dist", "theme-tuner"];

/** @hime5 plover.tune-theme.no-app-error */
const taggedError = Schema.TaggedError;

/** @internal */
export class NoApp extends taggedError<NoApp, { readonly brand: unique symbol }>()("NoApp", {
  message: Schema.String,
}) {}

const emptied = (out: string): Effect.Effect<void, PlatformError.PlatformError, Files> =>
  Effect.gen(function* empty() {
    const fs = yield* FileSystem.FileSystem;
    yield* fs.remove(out, { recursive: true, force: true });
    yield* fs.makeDirectory(out, { recursive: true });
  });

const tunerFor = (
  root: string,
  out: string,
): Effect.Effect<
  void,
  PlatformError.PlatformError | Schema.SchemaError | BuildError | NoApp | TunerBuildFailed,
  Files
> =>
  Effect.gen(function* tuner() {
    yield* builtApp(root, SEED);
    const graph = yield* graphIn(root);
    const app = yield* Effect.fromOption(Arr.head(graph.apps)).pipe(
      Effect.mapError(() => NoApp.make({ message: "The build wrote no app into its graph." })),
    );
    const config = yield* appConfigIn(root);
    const theme = yield* appTheme(root, declaredBy(config.plugins));
    yield* emptied(out);
    const pages = yield* Effect.scoped(
      stillPages({ root, out, base: graph.base, app, seed: SEED }),
    );
    yield* copiedApp(root, out, graph.base);
    yield* builtTuner(root, out, { theme, pages });
  });

/** @stability experimental */
export const buildThemeTuner = (root: string): Promise<string> =>
  Effect.gen(function* built() {
    const path = yield* Path.Path;
    const out = path.join(root, ...OUT_FOLDER);
    yield* tunerFor(root, out);
    return path.join(out, "index.html");
  }).pipe(Effect.provide(nodeServices), Effect.runPromise);
