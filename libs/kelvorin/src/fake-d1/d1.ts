import type { D1Database } from "@cloudflare/workers-types";
import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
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
import { Miniflare } from "miniflare";

import { heldByWorker, reopenable } from "#/miniflare.ts";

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
  closeDatabase: Effect.Effect<void>;
}>;

/** @hime5 kelvorin.d1.services */
const services = ManagedRuntime.make(Layer.mergeAll(nodeFileSystem, nodePath));

/** @hime5 kelvorin.d1.binding */
const BINDING = "DB";

/** @hime5 kelvorin.d1.breakpoint */
const BREAKPOINT = "--> statement-breakpoint";

/** @hime5 kelvorin.d1.empty-worker */
const EMPTY_WORKER = "export default { fetch: () => new Response(null) };";

/** @hime5 kelvorin.d1.worker-name */
const WORKER_NAME = "d1";

/** @hime5 kelvorin.d1.main-module */
const MAIN_MODULE = "worker.mjs";

/** @hime5 kelvorin.d1.compatibility-date */
const COMPATIBILITY_DATE = "2026-12-01";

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

const deletions = (tables: readonly string[]): readonly string[] =>
  pipe(
    tables,
    Arr.map((table) => `DELETE FROM ${table}`),
  );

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
  const opened = reopenable({
    make: () =>
      new Miniflare({
        workers: [
          {
            config: {
              name: WORKER_NAME,
              compatibilityDate: COMPATIBILITY_DATE,
              manifest: {
                mainModule: MAIN_MODULE,
                modules: { [MAIN_MODULE]: { type: "esm", contents: EMPTY_WORKER } },
              },
              env: { [BINDING]: { type: "d1", id: BINDING } },
            },
          },
        ],
        unsafeRuntimeEnv: tailRuntimeEnv(),
      }),
    prepare: (miniflare) => migratedD1(miniflare, BINDING, source.migrations),
  });
  heldByWorker(opened);
  const database = opened.current;
  return {
    database,
    resetDatabase: database.pipe(
      Effect.flatMap((found) => runAll(found, deletions(source.tables))),
    ),
    closeDatabase: opened.close,
  };
};
