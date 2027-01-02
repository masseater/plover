import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Predicate,
  String as Str,
  pipe,
} from "effect";

import {
  ACT_SUFFIX,
  APP,
  ENTRY,
  SOURCE,
  TYPES,
  exists,
  servesOnlyActs,
} from "#/app-files/index.ts";
import { ifAbsent } from "#/node-files/index.ts";
import { parseSource } from "#/parse-source/index.ts";

import { checksWithin } from "./gate-scope.ts";
import { manifestOf } from "./package-manifest.ts";
import type { Gate } from "./source-gate.ts";

/** @hime5 plover.lint-workspace.plover */
const PLOVER = "@r_masseater/plover";

/** @hime5 plover.lint-workspace.app-files */
const APP_FILES: readonly string[] = [APP, ENTRY, TYPES];

/** @hime5 plover.lint-workspace.dependency-fields */
const DEPENDENCY_FIELDS: readonly string[] = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
];

/** @hime5 plover.lint-workspace.manifests */
const MANIFESTS: readonly string[] = ["**/package.json", "!**/node_modules", "!**/dist"];

/** @hime5 plover.lint-workspace.scripts */
const SCRIPTS: readonly string[] = ["**/*.ts", "**/*.tsx", "!**/node_modules"];

/** @hime5 plover.lint-workspace.alias */
const ALIAS = "#/";

/** @hime5 plover.lint-workspace.importers */
type Importers = ReadonlyMap<string, readonly string[]>;

type Found<Value> = Effect.Effect<Value, never, FileSystem.FileSystem | Path.Path>;

/** @hime5 plover.lint-workspace.edge */
interface Edge {
  readonly from: string;
  readonly to: string;
}

/**
 * @hime5 plover.lint-workspace.workspace
 * @internal
 */
export interface Workspace {
  readonly root: string;
  readonly app: boolean;
  readonly importers: Importers;
}

const dependsOnPlover = (manifest: unknown): boolean =>
  pipe(
    DEPENDENCY_FIELDS,
    Arr.some(
      (field) =>
        Predicate.hasProperty(manifest, field) && Predicate.hasProperty(manifest[field], PLOVER),
    ),
  );

const targetOf =
  (path: Path.Path, source: string, file: string) =>
  (specifier: string): Option.Option<string> => {
    if (Str.startsWith(ALIAS)(specifier)) {
      return Option.some(path.join(source, Str.slice(ALIAS.length)(specifier)));
    }
    return pipe(
      Option.some(specifier),
      Option.filter(Str.startsWith(".")),
      Option.map((relative) => path.join(file, "..", relative)),
    );
  };

const specifiersIn = Effect.fnUntraced(function* specifiers(
  file: string,
): Effect.fn.Return<readonly string[], never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem;
  const code = yield* fs.readFileString(file).pipe(ifAbsent(() => ""));
  const { module } = yield* parseSource(file, code);
  const exported = pipe(
    module.staticExports,
    Arr.flatMap(({ entries }) => entries),
    Arr.flatMap(({ moduleRequest }) => Arr.fromNullishOr(moduleRequest)),
  );
  const imported = pipe(
    module.staticImports,
    Arr.map(({ moduleRequest }) => moduleRequest),
  );
  return pipe(
    [...imported, ...exported],
    Arr.map(({ value }) => value),
  );
});

const edgesFrom = (
  source: string,
): ((from: string) => Effect.Effect<readonly Edge[], never, FileSystem.FileSystem | Path.Path>) =>
  Effect.fnUntraced(function* edges(
    from: string,
  ): Effect.fn.Return<readonly Edge[], never, FileSystem.FileSystem | Path.Path> {
    const path = yield* Path.Path;
    const specifiers = yield* specifiersIn(from);
    return pipe(
      specifiers,
      Arr.map(targetOf(path, source, from)),
      Arr.getSomes,
      Arr.map((to) => ({ from, to })),
    );
  });

const byTarget = (edges: readonly Edge[]): Importers => {
  const importers = new Map<string, string[]>();
  for (const { from, to } of edges) {
    importers.getOrInsertComputed(to, () => []).push(from);
  }
  return importers;
};

const filesIn = Effect.fnUntraced(function* filesIn(
  root: string,
  filter: readonly string[],
): Effect.fn.Return<readonly string[], never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const found = yield* fs.glob(filter, { root }).pipe(ifAbsent((): string[] => []));
  return pipe(
    found,
    Arr.map((file) => path.resolve(root, file)),
  );
});

const importersWithin = Effect.fnUntraced(function* importers(source: string) {
  const files = yield* filesIn(source, SCRIPTS);
  if (!pipe(files, Arr.some(Str.endsWith(ACT_SUFFIX)))) {
    return byTarget([]);
  }
  const edges = yield* Effect.forEach(files, edgesFrom(source), { concurrency: "unbounded" });
  return byTarget(Arr.flatten(edges));
});

const isApp = (root: string): Found<boolean> =>
  Effect.forEach(APP_FILES, (file) => exists(root, file), { concurrency: "unbounded" }).pipe(
    Effect.map(Arr.some(Boolean)),
    ifAbsent(() => false),
  );

const isPlover = (specifier: string): boolean =>
  specifier === PLOVER || Str.startsWith(`${PLOVER}/`)(specifier);

const importsPlover = Effect.fnUntraced(function* imports(source: string) {
  const files = yield* filesIn(source, SCRIPTS);
  const specifiers = yield* Effect.forEach(files, specifiersIn, { concurrency: "unbounded" });
  return pipe(Arr.flatten(specifiers), Arr.some(isPlover));
});

const placed = Effect.fnUntraced(function* placed(root: string) {
  const path = yield* Path.Path;
  const source = path.join(root, SOURCE);
  const app = yield* isApp(root);
  if (!app && !(yield* importsPlover(source))) {
    return Option.none<Workspace>();
  }
  const importers = yield* importersWithin(source);
  return Option.some<Workspace>({ root, app, importers });
});

const workspaceAt = Effect.fnUntraced(function* workspace(manifestFile: string) {
  const path = yield* Path.Path;
  const root = path.dirname(manifestFile);
  const found = pipe(
    manifestOf(path.join(root, SOURCE)),
    Option.filter(({ manifest }) => dependsOnPlover(manifest)),
  );
  if (Option.isNone(found)) {
    return Option.none<Workspace>();
  }
  return yield* placed(root);
});

/** @internal */
export const workspacesUnder = Effect.fnUntraced(function* workspaces(directory: string) {
  const path = yield* Path.Path;
  const own = pipe(
    manifestOf(path.join(directory, SOURCE)),
    Option.map(({ file }) => file),
    Option.toArray,
  );
  const manifests = Arr.dedupe([...own, ...(yield* filesIn(directory, MANIFESTS))]);
  const found = yield* Effect.forEach(manifests, workspaceAt, { concurrency: "unbounded" });
  return pipe(
    Arr.getSomes(found),
    Arr.sortWith(({ root }) => -root.length, Order.Number),
  );
});

/** @internal */
export const lintsIn =
  (workspaces: readonly Workspace[]) =>
  (gate: Gate, file: string): boolean =>
    pipe(
      workspaces,
      Arr.findFirst(({ root }) => Str.startsWith(`${root}/`)(file)),
      Option.filter(({ app }) => app || gate.reach === "workspace"),
      Option.exists(
        ({ root, importers }) =>
          checksWithin([])({ ...gate, reach: "app" }, root, file) &&
          !servesOnlyActs((id) => importers.get(id) ?? [], file),
      ),
    );
