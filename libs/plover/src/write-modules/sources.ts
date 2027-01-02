import type { FileSystem } from "effect";
import { Array as Arr, Config, Effect, Option, Path, Schema, pipe } from "effect";
import type { ResolvedConfig } from "vite-plus";

import { APP, ENTRY, SOURCE, TYPES, exists, presentIds } from "#/app-files/index.ts";

import { serverModule, servicesModule } from "./codegen.ts";
import { NO_PAGES, devTemplate } from "./page-template.ts";
import { resolveAll } from "./resolve-services.ts";
import type { Resolver } from "./resolve-services.ts";
import { scanServerFiles } from "./server-files.ts";
import type { ServerFile } from "./server-files.ts";
import { serviceNameOf } from "./service-name.ts";
import type { BuiltPages, Failure, Sources } from "./source-context.ts";
import { absoluteBase, configOf } from "./source-context.ts";
import { layersOf, writeTypes } from "./types-file.ts";

const serverFilesOf = (
  config: ResolvedConfig,
): Effect.Effect<readonly ServerFile[], Failure, FileSystem.FileSystem | Path.Path> =>
  Path.Path.pipe(
    Effect.flatMap((path) =>
      scanServerFiles({
        directory: path.resolve(config.root, SOURCE),
        entry: path.join(config.root, ENTRY),
      }),
    ),
  );

const encodeOrigins = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)));

const devOriginOf = (sources: Sources): Option.Option<string> =>
  pipe(
    sources.server,
    Option.flatMap((server) => Option.fromNullishOr(server.resolvedUrls)),
    Option.flatMap((urls) => Arr.head(urls.local)),
    Option.map((url) => new URL(url).origin),
  );

const devLine = (sources: Sources): Effect.Effect<string, Schema.SchemaError> =>
  devOriginOf(sources).pipe(
    Option.toArray,
    encodeOrigins,
    Effect.map((origins) => `export const devTelemetry = ${origins};\n`),
  );

/** @internal */
export const servicesSource = Effect.fnUntraced(function* services({
  sources,
  resolver,
}: Readonly<{ sources: Sources; resolver: Resolver }>) {
  const path = yield* Path.Path;
  const config = yield* configOf(sources);
  const base = yield* absoluteBase(config.base);
  const files = yield* serverFilesOf(config);
  const resolved = yield* resolveAll(resolver, files);
  const service = yield* serviceNameOf(config.root);
  yield* writeTypes({
    types: path.resolve(config.root, TYPES),
    directory: path.resolve(config.root, SOURCE),
    services: resolved,
    files,
    entry: yield* exists(config.root, ENTRY),
    root: config.root,
  });
  for (const { file } of files) {
    resolver.addWatchFile(file);
  }
  return yield* Effect.all(
    [servicesModule({ services: resolved, base, service }), devLine(sources)],
    {
      concurrency: 1,
    },
  ).pipe(Effect.map(Arr.join("")));
});

const pagesOf = Effect.fnUntraced(function* pagesOf(
  sources: Sources,
  root: string,
): Effect.fn.Return<BuiltPages, Failure, FileSystem.FileSystem | Path.Path> {
  if (Option.isSome(sources.built)) {
    return sources.built.value;
  }
  if (!(yield* exists(root, APP))) {
    return { template: NO_PAGES, pageTags: {} };
  }
  const html = yield* devTemplate;
  const template = yield* Option.match(sources.server, {
    onNone: () => Effect.succeed(html),
    onSome: (server) => Effect.promise(() => server.transformIndexHtml("/", html)),
  });
  return { template, pageTags: {} };
});

/** @hime5 plover.sources.built-version */
const builtVersion = Config.String("WORKERS_CI_COMMIT_SHA").pipe(
  Config.orElse(() => Config.String("GITHUB_SHA")),
  Config.withDefault("dev"),
  Effect.orDie,
);

/** @internal */
export const serverSource = Effect.fnUntraced(function* server(sources: Sources) {
  const config = yield* configOf(sources);
  const files = yield* serverFilesOf(config);
  const { template, pageTags } = yield* pagesOf(sources, config.root);
  const hasApp = yield* exists(config.root, APP);
  const version = yield* builtVersion;
  return yield* serverModule({
    layers: layersOf(files),
    apps: presentIds(APP, hasApp),
    template,
    pageTags,
    version,
  });
});
