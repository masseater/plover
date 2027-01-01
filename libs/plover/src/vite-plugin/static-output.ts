import { Effect } from "effect";
import type { Config, FileSystem, Path, PlatformError, Schema } from "effect";
import type { HttpClient } from "effect/http";

import { APP, exists } from "#/app-files/index.ts";
import type { BuildError } from "#/build-error/index.ts";
import { graphWritten, headersWritten, iconsWritten, withinLimits } from "#/check-output/index.ts";
import type { Declared } from "#/declare-site/index.ts";
import { prerender } from "#/prerender-pages/index.ts";
import type { BuildPlugins } from "#/prerender-pages/index.ts";
import { knownFontsWritten } from "#/style-theme/index.ts";
import type { FontOutput } from "#/style-theme/index.ts";

/**
 * @hime5 plover.static-output.built-app
 * @internal
 */
export interface BuiltApp extends FontOutput {
  readonly base: string;
  readonly declared: Declared;
}

/** @internal */
export const staticOutput = (
  built: BuiltApp,
  plugins: BuildPlugins,
): Effect.Effect<
  void,
  BuildError | PlatformError.PlatformError | Schema.SchemaError | Config.ConfigError,
  FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
> =>
  Effect.gen(function* output() {
    if (yield* exists(built.root, APP)) {
      yield* iconsWritten(built.root, built.client);
      const { page, graph } = yield* prerender(built, plugins);
      yield* graphWritten(built.root, graph);
      yield* knownFontsWritten(built, built.declared);
      yield* headersWritten(built.client, built.base, page);
    }
    yield* withinLimits(built);
  });
