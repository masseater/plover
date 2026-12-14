import { Array as Arr, Effect, Option, Schema, pipe } from "effect";

import { APP, STYLES, asId, exists, presentIds } from "./app-files.ts";
import { lines, literal } from "./codegen.ts";
import type { Code } from "./codegen.ts";
import { configOf } from "./source-context.ts";
import type { Generated, Sources } from "./source-context.ts";

/** @hime5 plover.client-source.client-runtime */
const CLIENT_RUNTIME = "@masseater.dev/plover/client";

/**
 * @hime5 plover.client-source.client-module
 * @internal
 */
export interface ClientModule {
  readonly app: string;
  readonly styles: readonly string[];
  readonly runtime: string;
  readonly browserSampleRate: number;
  readonly dev: boolean;
}

/** @hime5 plover.client-source.serve */
const SERVE = "serve";

/** @hime5 plover.client-source.options */
const options = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Struct({ browserSampleRate: Schema.Finite, dev: Schema.Boolean })),
);

/** @internal */
export const clientModule = ({
  app,
  styles,
  runtime,
  browserSampleRate,
  dev,
}: ClientModule): Code =>
  Effect.all(
    {
      start: literal(runtime),
      root: literal(app),
      sheets: Effect.forEach(styles, (sheet) => literal(sheet), { concurrency: 1 }),
      measured: options({ browserSampleRate, dev }),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ start, root, sheets, measured }) =>
      lines([
        `import { start } from ${start};`,
        `import { app } from ${root};`,
        ...pipe(
          sheets,
          Arr.map((sheet) => `import ${sheet};`),
        ),
        "",
        `start(app, ${measured});`,
      ]),
    ),
  );

/** @internal */
export const clientSource = (sources: Sources): Generated =>
  Effect.gen(function* client() {
    const config = yield* configOf(sources);
    const styles = yield* exists(config.root, STYLES);
    const linked = Option.isSome(sources.server);
    return yield* clientModule({
      app: asId(APP),
      styles: presentIds(STYLES, styles && !linked),
      runtime: CLIENT_RUNTIME,
      browserSampleRate: sources.browserSampleRate,
      dev: config.command === SERVE,
    });
  });
