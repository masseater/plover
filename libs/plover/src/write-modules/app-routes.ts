import { Array as Arr, Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";
import type { ESTree } from "vite/rolldown/utils";

import { APP, exists, rootFile } from "#/app-files/index.ts";
import { BuildError } from "#/build-error/index.ts";
import { importedAs, namedCalls, parseSource, valueImports } from "#/parse-source/index.ts";

import type { LayerExport } from "./codegen.ts";

/** @hime5 plover.app-routes.plover */
const PLOVER = "@r_masseater/plover";

/** @hime5 plover.app-routes.app-maker */
const APP_MAKER = "pages";

/** @hime5 plover.app-routes.own-file */
const OWN_FILE = "./app.ts";

/** @hime5 plover.app-routes.unnamed */
const UNNAMED = `plover checks every link against the routes of the app, and cannot tell which routes ${APP} has. Import the route union in ${APP}, or export it there, and pass it to pages() by its name: pages(AppRoute, { … }).`;

const declaredIn = (statement: ESTree.Node): readonly ESTree.VariableDeclarator[] => {
  if (statement.type !== "ExportNamedDeclaration" || statement.declaration === null) {
    return [];
  }
  const { declaration } = statement;
  if (declaration.type === "VariableDeclaration") {
    return declaration.declarations;
  }
  return [];
};

const exportsName = (program: ESTree.Program, name: string): boolean =>
  pipe(
    program.body,
    Arr.flatMap(declaredIn),
    Arr.some(({ id }) => id.type === "Identifier" && id.name === name),
  );

/** @internal */
export const routesIn = (program: ESTree.Program): Option.Option<LayerExport> => {
  const imports = valueImports(program);
  const makers = importedAs(imports, PLOVER, APP_MAKER);
  return pipe(
    namedCalls(program, makers),
    Arr.head,
    Option.flatMap(({ name: named }) =>
      pipe(
        imports,
        Arr.findFirst(({ name }) => name === named),
        Option.map(({ source, exported }) => ({ file: source, name: exported })),
        Option.orElse(() =>
          pipe(
            Option.some({ file: OWN_FILE, name: named }),
            Option.filter(() => exportsName(program, named)),
          ),
        ),
      ),
    ),
  );
};

const routesImported = (
  root: string,
): Effect.Effect<
  LayerExport,
  BuildError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* routes() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = rootFile(root, APP)(path);
    const { program } = yield* fs
      .readFileString(file)
      .pipe(Effect.flatMap((code) => parseSource(file, code)));
    const found = yield* Effect.fromOption(routesIn(program)).pipe(
      Effect.mapError(() => BuildError.make({ message: UNNAMED })),
    );
    if (Str.startsWith(".")(found.file)) {
      return { ...found, file: path.resolve(path.dirname(file), found.file) };
    }
    return found;
  });

/** @internal */
export const appRoutes = (
  root: string,
): Effect.Effect<
  Option.Option<LayerExport>,
  BuildError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> => Effect.when(routesImported(root), exists(root, APP));
