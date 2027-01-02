import { Effect, String as Str } from "effect";
import type { Option, PlatformError, Schema } from "effect";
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

/** @internal */
export const configOf = (sources: Sources): Effect.Effect<ResolvedConfig, BuildError> =>
  Effect.fromOption(sources.config).pipe(
    Effect.mapError(() =>
      BuildError.make({ message: "plover ran before Vite resolved its config." }),
    ),
  );

/** @internal */
export const absoluteBase = (base: string): Effect.Effect<string, BuildError> => {
  if (Str.startsWith("/")(base)) {
    return Effect.succeed(base);
  }
  return Effect.fail(
    BuildError.make({ message: `plover needs an absolute Vite base, not ${base}.` }),
  );
};
