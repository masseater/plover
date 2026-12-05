import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";
import type { ResolvedConfig } from "vite-plus";

import { APP, ENTRY, SOURCE, TYPES, asId, exists, presentIds } from "./app-files.ts";
import { BuildError } from "./build-error.ts";
import { serverModule, servicesModule, workerModule } from "./codegen.ts";
import type { ResolvedService } from "./codegen.ts";
import { NO_PAGES, devTemplate } from "./page-template.ts";
import { scanServerFiles } from "./server-files.ts";
import type { ServerFile } from "./server-files.ts";
import { configOf } from "./source-context.ts";
import type { Failure, Generated, Sources } from "./source-context.ts";
import { layersOf, writeTypes } from "./types-file.ts";
import { uniqueKeys } from "./unique-keys.ts";

const SERVER_RUNTIME = "@masseater.dev/plover/worker";

/** @internal */
export interface Resolver {
  readonly resolve: (source: string, importer: string) => Promise<Readonly<{ id: string }> | null>;
  readonly addWatchFile: (id: string) => void;
}

const PACKAGE_JSON = "package.json";

const decodePackage = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({ name: Schema.String })),
);

const BRIDGE = "@masseater.dev/plover/bridge";

const absoluteBase = (base: string): Effect.Effect<string, BuildError> => {
  if (Str.startsWith("/")(base)) {
    return Effect.succeed(base);
  }
  return Effect.fail(
    BuildError.make({ message: `plover needs an absolute Vite base, not ${base}.` }),
  );
};

const byKey = Order.mapInput(Order.String, ({ id, name }: ResolvedService) => `${id}#${name}`);

const sameService = (left: ResolvedService, right: ResolvedService): boolean =>
  left.id === right.id && left.name === right.name;

const resolveService =
  (resolver: Resolver, { file }: ServerFile) =>
  ({
    source,
    name,
  }: Readonly<{ source: string; name: string }>): Effect.Effect<readonly ResolvedService[]> =>
    Effect.promise(() => resolver.resolve(source, file)).pipe(
      Effect.map((found) =>
        pipe(
          Option.fromNullishOr(found),
          Option.map(({ id }) => ({ id, name, source })),
          Option.toArray,
        ),
      ),
    );

const servicesOf =
  (resolver: Resolver) =>
  (file: ServerFile): Effect.Effect<readonly ResolvedService[]> =>
    Effect.forEach(file.services, resolveService(resolver, file), { concurrency: 1 }).pipe(
      Effect.map(Arr.flatten),
    );

const resolveAll = (
  resolver: Resolver,
  files: readonly ServerFile[],
): Effect.Effect<readonly ResolvedService[], BuildError> =>
  Effect.forEach(files, servicesOf(resolver), { concurrency: 1 }).pipe(
    Effect.map((found) => Arr.sort(Arr.dedupeWith(Arr.flatten(found), sameService), byKey)),
    Effect.tap(uniqueKeys),
  );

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

/** @internal */
export const serviceNameOf = (
  root: string,
): Effect.Effect<
  string,
  PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* serviceName() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const text = yield* fs.readFileString(path.join(root, PACKAGE_JSON));
    const { name } = yield* decodePackage(text);
    return name;
  });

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
export const servicesSource = ({
  sources,
  resolver,
}: Readonly<{ sources: Sources; resolver: Resolver }>): Generated =>
  Effect.gen(function* services() {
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
      app: yield* exists(config.root, APP),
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

const templateOf = (
  sources: Sources,
  root: string,
): Effect.Effect<string, Failure, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* template() {
    if (Option.isSome(sources.built)) {
      return sources.built.value;
    }
    if (!(yield* exists(root, APP))) {
      return NO_PAGES;
    }
    const html = yield* devTemplate(root);
    return yield* Option.match(sources.server, {
      onNone: () => Effect.succeed(html),
      onSome: (server) => Effect.promise(() => server.transformIndexHtml("/", html)),
    });
  });

/** @internal */
export const serverSource = (sources: Sources): Generated =>
  Effect.gen(function* server() {
    const config = yield* configOf(sources);
    const files = yield* serverFilesOf(config);
    const template = yield* templateOf(sources, config.root);
    const hasApp = yield* exists(config.root, APP);
    return yield* serverModule({
      layers: layersOf(files),
      apps: presentIds(APP, hasApp),
      template,
    });
  });

/** @internal */
export const workerSource = (sources: Sources): Generated =>
  Effect.gen(function* worker() {
    const config = yield* configOf(sources);
    const service = yield* serviceNameOf(config.root);
    const entry = yield* exists(config.root, ENTRY);
    const entryId = Option.filter(Option.some(asId(ENTRY)), () => entry);
    return yield* workerModule({
      entry: entryId,
      server: SERVER_RUNTIME,
      bridge: BRIDGE,
      service,
      stage: config.mode,
    });
  });
