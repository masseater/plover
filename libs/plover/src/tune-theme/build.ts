import { Array as Arr, Console, Effect, FileSystem, Path, Schema } from "effect";
import type { PlatformError } from "effect";
import { Command } from "effect/cli";
import { constVoid } from "effect/Function";

import { builtApp, graphIn } from "#/harness/served-app.ts";
import type { Files } from "#/harness/served-app.ts";
import { appTheme } from "#/split-build/app-theme.ts";
import type { BuildError } from "#/split-build/build-error.ts";

import { stillPages } from "./app-pages.ts";
import { copiedApp } from "./app-sheet.ts";
import { builtTuner } from "./tuner-pages.ts";
import type { TunerBuildFailed } from "./tuner-pages.ts";

/** @hime5 plover.tune-theme.seed */
const SEED = 1;

/** @hime5 plover.tune-theme.out-folder */
const OUT_FOLDER = ["dist", "theme-tuner"] as const;

/** @hime5 plover.tune-theme.tagged-error */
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
    const theme = yield* appTheme(root, constVoid);
    yield* emptied(out);
    const pages = yield* Effect.scoped(
      stillPages({ root, out, base: graph.base, app, seed: SEED }),
    );
    yield* copiedApp(root, out, graph.base);
    yield* builtTuner(root, out, { theme, pages });
  });

/**
 * @hime5 plover.tune-theme.command
 * @internal
 */
export const tuneTheme = Command.make(
  "plover-tune-theme",
  {},
  Effect.fn(function* tuneTheme() {
    const path = yield* Path.Path;
    const root = path.resolve(".");
    const out = path.join(root, ...OUT_FOLDER);
    yield* tunerFor(root, out);
    yield* Console.log(path.join(out, "index.html"));
  }),
);
