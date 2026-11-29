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
import type { ResolvedConfig, ViteBuilder, ViteDevServer } from "vite-plus";

import { REGISTER_MODULE } from "#/shared/config/index.ts";

import { serverModule, servicesModule, typesModule, workerModule } from "./codegen.ts";
import type { LayerExport, ResolvedService } from "./codegen.ts";
import { scanServerFiles } from "./server-files.ts";
import type { ServerFile, ServerFileError } from "./server-files.ts";

/** @internal */
export interface Sources {
  readonly config: Option.Option<ResolvedConfig>;
  readonly server: Option.Option<ViteDevServer>;
  readonly built: Option.Option<string>;
  readonly source: string;
  readonly types: string;
  readonly entry: string;
}

/** @internal */
export interface Resolver {
  readonly resolve: (source: string, importer: string) => Promise<Readonly<{ id: string }> | null>;
  readonly addWatchFile: (id: string) => void;
}

const taggedError = Schema.TaggedError;

/** @internal */
export class BuildError extends taggedError<BuildError, { readonly brand: unique symbol }>()(
  "BuildError",
  { message: Schema.String },
  { identifier: "BuildError" },
) {}

/** @internal */
export type Failure =
  | BuildError
  | ServerFileError
  | PlatformError.PlatformError
  | Schema.SchemaError;

/** @internal */
export type Generated = Effect.Effect<string, Failure, FileSystem.FileSystem | Path.Path>;

const INDEX_HTML = "index.html";

const NO_PAGES = "";

const PACKAGE_JSON = "package.json";

const decodePackage = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({ name: Schema.String })),
);

const BRIDGE = "@masseater.dev/plover/bridge";

const configOf = (sources: Sources): Effect.Effect<ResolvedConfig, BuildError> =>
  Effect.fromOption(sources.config).pipe(
    Effect.mapError(() =>
      BuildError.make({ message: "plover ran before Vite resolved its config." }),
    ),
  );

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
): Effect.Effect<readonly ResolvedService[]> =>
  Effect.forEach(files, servicesOf(resolver), { concurrency: 1 }).pipe(
    Effect.map((found) => Arr.sort(Arr.dedupeWith(Arr.flatten(found), sameService), byKey)),
  );

const layersOf = (files: readonly ServerFile[]): readonly LayerExport[] =>
  pipe(
    files,
    Arr.flatMap(({ file, layers }) =>
      pipe(
        layers,
        Arr.map((name) => ({ file, name })),
      ),
    ),
  );

const specifier =
  (path: Path.Path, from: string) =>
  (to: string): string => {
    const relative = path.relative(path.dirname(from), to);
    if (Str.startsWith(".")(relative)) {
      return relative;
    }
    return `./${relative}`;
  };

const typeSource =
  (relative: (to: string) => string) =>
  (service: ResolvedService): ResolvedService => {
    if (Str.startsWith(".")(service.source)) {
      return { ...service, id: relative(service.id) };
    }
    return { ...service, id: service.source };
  };

const writeTypes = (
  types: string,
  services: readonly ResolvedService[],
  files: readonly ServerFile[],
): Effect.Effect<
  void,
  PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const relative = specifier(path, types);
    const relativeLayer = ({ file, name }: LayerExport): LayerExport => ({
      file: relative(file),
      name,
    });
    const typed = typeSource(relative);
    const code = yield* typesModule({
      services: pipe(services, Arr.map(typed)),
      layers: pipe(layersOf(files), Arr.map(relativeLayer)),
      register: REGISTER_MODULE,
    });
    const current = yield* fs.readFileString(types).pipe(Effect.orElseSucceed(() => ""));
    if (current !== code) {
      yield* fs.writeFileString(types, code);
    }
  });

const serverFilesOf = (
  sources: Sources,
  config: ResolvedConfig,
): Effect.Effect<readonly ServerFile[], Failure, FileSystem.FileSystem | Path.Path> =>
  Path.Path.pipe(
    Effect.flatMap((path) =>
      scanServerFiles({
        directory: path.resolve(config.root, sources.source),
        entry: path.join(config.root, sources.entry),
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

/** @internal */
export const servicesSource = ({
  sources,
  resolver,
}: Readonly<{ sources: Sources; resolver: Resolver }>): Generated =>
  Effect.gen(function* services() {
    const path = yield* Path.Path;
    const config = yield* configOf(sources);
    const base = yield* absoluteBase(config.base);
    const files = yield* serverFilesOf(sources, config);
    const resolved = yield* resolveAll(resolver, files);
    const service = yield* serviceNameOf(config.root);
    yield* writeTypes(path.resolve(config.root, sources.types), resolved, files);
    for (const { file } of files) {
      resolver.addWatchFile(file);
    }
    return yield* servicesModule({ services: resolved, base, service });
  });

const templateOf = (
  sources: Sources,
  root: string,
): Effect.Effect<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* template() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    if (Option.isSome(sources.built)) {
      return sources.built.value;
    }
    const page = path.join(root, INDEX_HTML);
    if (!(yield* fs.exists(page))) {
      return NO_PAGES;
    }
    const html = yield* fs.readFileString(page);
    return yield* Option.match(sources.server, {
      onNone: () => Effect.succeed(html),
      onSome: (server) => Effect.promise(() => server.transformIndexHtml("/", html)),
    });
  });

/** @internal */
export const serverSource = (sources: Sources): Generated =>
  Effect.gen(function* server() {
    const config = yield* configOf(sources);
    const files = yield* serverFilesOf(sources, config);
    const template = yield* templateOf(sources, config.root);
    return yield* serverModule({ layers: layersOf(files), template });
  });

/** @internal */
export const workerSource = (sources: Sources): Generated =>
  Effect.gen(function* worker() {
    const config = yield* configOf(sources);
    const service = yield* serviceNameOf(config.root);
    return yield* workerModule({
      entry: sources.entry,
      bridge: BRIDGE,
      service,
      stage: config.mode,
    });
  });

/** @internal */
export const takeTemplate = (
  builder: ViteBuilder,
): Effect.Effect<
  string,
  BuildError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* take() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const client = yield* Effect.fromNullishOr(builder.environments["client"]).pipe(
      Effect.mapError(() =>
        BuildError.make({ message: "plover needs Vite's client environment." }),
      ),
    );
    if (!(yield* fs.exists(path.resolve(client.config.root, INDEX_HTML)))) {
      return NO_PAGES;
    }
    yield* Effect.promise(() => builder.build(client));
    const html = path.resolve(client.config.root, client.config.build.outDir, INDEX_HTML);
    const template = yield* fs.readFileString(html);
    yield* fs.remove(html);
    return template;
  });
