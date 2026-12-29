import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";
import type { PlatformError, Schema } from "effect";
import { format } from "oxfmt";

import { BuildError } from "#/build-error/index.ts";

import { typesModule } from "./codegen.ts";
import type { LayerExport, ResolvedService } from "./codegen.ts";
import type { ServerFile } from "./server-files.ts";

/** @hime5 plover.register-module.register-module */
const REGISTER_MODULE = "@r_masseater/plover/register";

/** @internal */
export const layersOf = (files: readonly ServerFile[]): readonly LayerExport[] =>
  pipe(
    files,
    Arr.flatMap(({ file, layers }) =>
      pipe(
        layers,
        Arr.map((name) => ({ file, name })),
      ),
    ),
  );

/** @internal */
export const formatted = (file: string, code: string): Effect.Effect<string, BuildError> =>
  Effect.tryPromise({
    try: () => format(file, code),
    catch: (cause) =>
      BuildError.make({ message: `plover could not format ${file}: ${String(cause)}` }),
  }).pipe(Effect.map((result) => result.code));

/** @internal */
export const writeChanged = (
  file: string,
  text: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const current = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => ""));
    if (current !== text) {
      yield* fs.makeDirectory(path.dirname(file), { recursive: true });
      yield* fs.writeFileString(file, text);
    }
  });

const specifier =
  (path: Path.Path, directory: string) =>
  (to: string): string =>
    `#/${path.relative(directory, to)}`;

const typeSource =
  (internal: (to: string) => string) =>
  (service: ResolvedService): ResolvedService => {
    if (Str.startsWith(".")(service.source)) {
      return { ...service, id: internal(service.id) };
    }
    return { ...service, id: service.source };
  };

/** @internal */
export const writeTypes = ({
  types,
  directory,
  services,
  files,
  entry,
  app,
}: Readonly<{
  types: string;
  directory: string;
  services: readonly ResolvedService[];
  files: readonly ServerFile[];
  entry: boolean;
  app: boolean;
}>): Effect.Effect<
  void,
  BuildError | PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* write() {
    const path = yield* Path.Path;
    const internal = specifier(path, directory);
    const internalLayer = ({ file, name }: LayerExport): LayerExport => ({
      file: internal(file),
      name,
    });
    const typed = typeSource(internal);
    const code = yield* typesModule({
      services: pipe(services, Arr.map(typed)),
      layers: pipe(layersOf(files), Arr.map(internalLayer)),
      register: REGISTER_MODULE,
      entry,
      app,
    }).pipe(Effect.flatMap((text) => formatted(types, text)));
    yield* writeChanged(types, code);
  });
