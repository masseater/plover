import type { D1Database } from "@cloudflare/workers-types";
import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Layer,
  ManagedRuntime,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect/PlatformError";
import type { Miniflare } from "miniflare";

import { openBinding } from "#/open-binding.ts";

/** @hime5 kelvorin.d1.source */
export type Source = Readonly<{ migrations: string; tables: readonly string[] }>;

/** @hime5 kelvorin.d1.d1-binding */
const D1Binding = Schema.declare(
  (input: unknown): input is D1Database =>
    typeof input === "object" && input !== null && "prepare" in input && "batch" in input,
);

/** @hime5 kelvorin.d1.handle */
export type D1 = Readonly<{
  database: Effect.Effect<D1Database>;
  resetDatabase: Effect.Effect<void>;
}>;

/** @hime5 kelvorin.d1.services */
const services = ManagedRuntime.make(Layer.mergeAll(nodeFileSystem, nodePath));

/** @hime5 kelvorin.d1.binding */
const BINDING = "DB";

/** @hime5 kelvorin.d1.breakpoint */
const BREAKPOINT = "--> statement-breakpoint";

/** @hime5 kelvorin.d1.defer-foreign-keys */
const DEFER_FOREIGN_KEYS = "PRAGMA defer_foreign_keys = on";

/** @hime5 kelvorin.d1.worker-name */
const WORKER_NAME = "d1";

const statementsIn = (sql: string): readonly string[] =>
  pipe(sql, Str.split(BREAKPOINT), Arr.map(Str.trim), Arr.filter(Str.isNonEmpty));

const migrationStatements = Effect.fn(function* migrationStatements(migrations: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* path.fromFileUrl(new URL(migrations));
  const names = yield* fileSystem.readDirectory(folder);
  const readMigration = (name: string): Effect.Effect<string, PlatformError> =>
    fileSystem.readFileString(path.join(folder, name, "migration.sql"));
  const files = yield* pipe(
    names,
    Arr.sortWith((name: string) => name, Str.Order),
    (items) => Effect.forEach(items, readMigration, { concurrency: 1 }),
  );
  return pipe(files, Arr.flatMap(statementsIn));
});

const runAll = (database: D1Database, statements: readonly string[]): Effect.Effect<void> =>
  Effect.forEach(statements, (sql) => Effect.promise(() => database.prepare(sql).run()), {
    concurrency: 1,
    discard: true,
  });

const quoted = (name: string): string => `"${pipe(name, Str.replaceAll('"', '""'))}"`;

const emptyAll = (database: D1Database, tables: readonly string[]): Effect.Effect<void> => {
  const deletions = pipe(
    tables,
    Arr.map((table) => `DELETE FROM ${quoted(table)}`),
    Arr.prepend(DEFER_FOREIGN_KEYS),
    Arr.map((sql) => database.prepare(sql)),
  );
  return Effect.asVoid(Effect.promise(() => database.batch(deletions)));
};

export const migratedD1 = (
  miniflare: Miniflare,
  binding: string,
  migrations: string,
): Effect.Effect<D1Database> =>
  Effect.gen(function* migrate() {
    const found: unknown = yield* Effect.promise(() => miniflare.getD1Database(binding));
    const database = yield* Schema.decodeUnknownEffect(D1Binding)(found).pipe(Effect.orDie);
    const statements = yield* Effect.promise(() =>
      services.runPromise(migrationStatements(migrations).pipe(Effect.orDie)),
    );
    yield* runAll(database, statements);
    return database;
  });

export const makeD1 = (source: Source): D1 => {
  const database = openBinding({
    name: WORKER_NAME,
    env: { [BINDING]: { type: "d1", id: BINDING } },
    ready: (miniflare) => migratedD1(miniflare, BINDING, source.migrations),
  });
  return {
    database,
    resetDatabase: database.pipe(Effect.flatMap((found) => emptyAll(found, source.tables))),
  };
};
