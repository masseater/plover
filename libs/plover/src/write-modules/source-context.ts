import { Effect } from "effect";
import type { FileSystem, Option, Path, PlatformError, Schema } from "effect";
import type { ResolvedConfig, ViteDevServer } from "vite-plus";

import { BuildError } from "#/build-error/index.ts";

import type { ServerFileError } from "./server-files.ts";

/**
 * @hime5 plover.source-context.built-pages
 * @internal
 */
export interface BuiltPages {
  readonly template: string;
  readonly pageTags: Readonly<Record<string, string>>;
}

/**
 * @hime5 plover.source-context.sources
 * @internal
 */
export interface Sources {
  readonly config: Option.Option<ResolvedConfig>;
  readonly server: Option.Option<ViteDevServer>;
  readonly built: Option.Option<BuiltPages>;
  readonly browserSampleRate: number;
}

/**
 * @hime5 plover.source-context.failure
 * @internal
 */
export type Failure =
  | BuildError
  | ServerFileError
  | PlatformError.PlatformError
  | Schema.SchemaError;

/**
 * @hime5 plover.source-context.generated
 * @internal
 */
export type Generated = Effect.Effect<string, Failure, FileSystem.FileSystem | Path.Path>;

/** @internal */
export const configOf = (sources: Sources): Effect.Effect<ResolvedConfig, BuildError> =>
  Effect.fromOption(sources.config).pipe(
    Effect.mapError(() =>
      BuildError.make({ message: "plover ran before Vite resolved its config." }),
    ),
  );
