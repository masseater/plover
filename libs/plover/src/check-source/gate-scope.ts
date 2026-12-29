import { fileURLToPath } from "node:url";

import { matcher } from "@r_masseater/quinvaro/glob";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Path,
  Record,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { PACKAGE_URL } from "#/package-url.ts";
import { SERVER_FILE_GLOBS } from "#/write-modules/index.ts";

/**
 * @hime5 plover.gate-scope.scope
 * @internal
 */
export interface Scope {
  readonly reach: "app" | "workspace";
  readonly servers?: true;
}

/** @hime5 plover.gate-scope.typescript */
const TYPESCRIPT = ["**/*.ts", "**/*.tsx"];

/** @hime5 plover.gate-scope.outside-app */
const OUTSIDE_APP = [
  "**/node_modules/**",
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/src/generated/**",
  "**/*.act.ts",
];

const excludedBy = (scope: Scope): readonly string[] => {
  if (scope.servers === true) {
    return OUTSIDE_APP;
  }
  return [...OUTSIDE_APP, ...SERVER_FILE_GLOBS];
};

/** @hime5 plover.gate-scope.plover-package */
const PLOVER_PACKAGE = fileURLToPath(PACKAGE_URL);

/** @hime5 plover.gate-scope.linked-spec */
const LINKED_SPEC = "workspace:";

/** @hime5 plover.gate-scope.dependency-specs */
const DependencySpecs = Schema.Record(Schema.String, Schema.String);

/** @hime5 plover.gate-scope.plover-manifest */
const PloverManifest = Schema.fromJsonString(
  Schema.Struct({
    dependencies: Schema.optional(DependencySpecs),
    devDependencies: Schema.optional(DependencySpecs),
  }),
);

const linkedNames = ({
  dependencies = {},
  devDependencies = {},
}: typeof PloverManifest.Type): readonly string[] =>
  pipe(
    Record.toEntries({ ...dependencies, ...devDependencies }),
    Arr.filter(([, spec]) => Str.startsWith(LINKED_SPEC)(spec)),
    Arr.map(([name]) => name),
  );

/** @internal */
export const ploverRoots: Effect.Effect<
  readonly string[],
  never,
  FileSystem.FileSystem | Path.Path
> = Effect.gen(function* roots() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const linked = yield* fs.readFileString(path.join(PLOVER_PACKAGE, "package.json")).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(PloverManifest)),
    Effect.map(linkedNames),
    Effect.orElseSucceed((): readonly string[] => []),
  );
  const found = yield* Effect.forEach(
    linked,
    (name) =>
      fs.realPath(path.join(PLOVER_PACKAGE, "node_modules", name)).pipe(
        Effect.map((real) => `${real}/`),
        Effect.option,
      ),
    { concurrency: 1 },
  );
  return [PLOVER_PACKAGE, ...Arr.getSomes(found)];
});

const gated =
  (plover: readonly string[]) =>
  (scope: Scope, root: string, id: string): boolean => {
    if (scope.reach === "app") {
      return Str.startsWith(`${root}/src/`)(id);
    }
    return !pipe(
      plover,
      Arr.some((own) => Str.startsWith(own)(id)),
    );
  };

/** @hime5 plover.gate-scope.typescript-file */
const TYPESCRIPT_FILE = matcher(TYPESCRIPT);

/** @internal */
export const checksWithin =
  (plover: readonly string[]) =>
  (scope: Scope, root: string, id: string): boolean =>
    gated(plover)(scope, root, id) && !matcher(excludedBy(scope))(id) && TYPESCRIPT_FILE(id);

/** @internal */
export const checks: (scope: Scope, root: string, id: string) => boolean = checksWithin([
  PLOVER_PACKAGE,
]);

/** @internal */
export const scriptFilter = (): { include: string[]; exclude: string[] } => ({
  include: TYPESCRIPT,
  exclude: OUTSIDE_APP,
});
