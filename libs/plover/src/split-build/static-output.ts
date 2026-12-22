import { Effect } from "effect";
import type { Config, FileSystem, Path, PlatformError, Schema } from "effect";
import type { HttpClient } from "effect/http";

import { APP, exists } from "./app-files.ts";
import type { BuildError } from "./build-error.ts";
import { graphWritten } from "./graph-file.ts";
import { headersWritten } from "./headers-file.ts";
import { iconsWritten } from "./icons.ts";
import { knownFontsWritten } from "./known-fonts.ts";
import { withinLimits } from "./output-limits.ts";
import { prerender } from "./prerender.ts";
import type { BuildPlugins } from "./prerender.ts";

/**
 * @hime5 plover.static-output.built-app
 * @internal
 */
export interface BuiltApp {
  readonly root: string;
  readonly worker: string;
  readonly client: string;
  readonly base: string;
  readonly screens: readonly string[];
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
      yield* knownFontsWritten(built);
      yield* headersWritten(built.client, built.base, page);
    }
    yield* withinLimits(built);
  });
