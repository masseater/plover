import { Effect } from "effect";
import type { FileSystem, Option, Path, PlatformError, Schema } from "effect";
import type { ResolvedConfig, ViteDevServer } from "vite-plus";

import { BuildError } from "./build-error.ts";
import type { ServerFileError } from "./server-files.ts";

/** @internal */
export interface Sources {
  readonly config: Option.Option<ResolvedConfig>;
  readonly server: Option.Option<ViteDevServer>;
  readonly built: Option.Option<string>;
}

/** @internal */
export type Failure =
  | BuildError
  | ServerFileError
  | PlatformError.PlatformError
  | Schema.SchemaError;

/** @internal */
export type Generated = Effect.Effect<string, Failure, FileSystem.FileSystem | Path.Path>;

/** @internal */
export const configOf = (sources: Sources): Effect.Effect<ResolvedConfig, BuildError> =>
  Effect.fromOption(sources.config).pipe(
    Effect.mapError(() =>
      BuildError.make({ message: "plover ran before Vite resolved its config." }),
    ),
  );
