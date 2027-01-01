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

const edgesFrom =
  (source: string) =>
  (from: string): Effect.Effect<readonly Edge[], never, FileSystem.FileSystem | Path.Path> =>
    Effect.gen(function* edges() {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const code = yield* fs.readFileString(from).pipe(Effect.orElseSucceed(() => ""));
      const { module } = yield* parseSource(from, code);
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
        Arr.map(({ value }) => targetOf(path, source, from)(value)),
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

const filesIn = (
  root: string,
  filter: readonly string[],
): Effect.Effect<readonly string[], never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* files() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const found = yield* fs.glob(filter, { root }).pipe(Effect.orElseSucceed(() => []));
    return pipe(
      found,
      Arr.map((file) => path.resolve(root, file)),
    );
  });

const importersWithin = (source: string): Found<Importers> =>
  Effect.gen(function* importers() {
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
    Effect.orElseSucceed(() => false),
  );

const workspaceAt = (manifestFile: string): Found<Option.Option<Workspace>> =>
  Effect.gen(function* workspace() {
    const path = yield* Path.Path;
    const root = path.dirname(manifestFile);
    const found = pipe(
      manifestOf(path.join(root, SOURCE)),
      Option.filter(({ manifest }) => dependsOnPlover(manifest)),
    );
    if (Option.isNone(found)) {
      return Option.none();
    }
    const app = yield* isApp(root);
    const importers = yield* importersWithin(path.join(root, SOURCE));
    return Option.some({ root, app, importers });
  });

/** @internal */
export const workspacesUnder = (directory: string): Found<readonly Workspace[]> =>
  Effect.gen(function* workspaces() {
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
