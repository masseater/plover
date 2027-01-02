import { Array as Arr, Effect, Option, Path, String as Str, pipe } from "effect";
import type { FileSystem, PlatformError, Schema } from "effect";

import { viteId } from "#/app-files/index.ts";
import type { BuildError } from "#/build-error/index.ts";
import { formatted, writeChanged } from "#/write-files/index.ts";

import { appRoutes } from "./app-routes.ts";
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

const specifier =
  (path: Path.Path, directory: string) =>
  (to: string): string =>
    `#/${viteId(path.relative(directory, to))}`;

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
  root,
}: Readonly<{
  types: string;
  directory: string;
  services: readonly ResolvedService[];
  files: readonly ServerFile[];
  entry: boolean;
  root: string;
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
    const routes = yield* appRoutes(root);
    const code = yield* typesModule({
      services: pipe(services, Arr.map(typed)),
      layers: pipe(layersOf(files), Arr.map(internalLayer)),
      register: REGISTER_MODULE,
      entry,
      routes: pipe(
        routes,
        Option.map((found) =>
          pipe(
            Option.some(found),
            Option.filter(({ file }) => path.isAbsolute(file)),
            Option.match({ onNone: () => found, onSome: internalLayer }),
          ),
        ),
      ),
    }).pipe(Effect.flatMap((text) => formatted(types, text)));
    yield* writeChanged(types, code);
  });
