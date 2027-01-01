import type { D1Database } from "@cloudflare/workers-types";
import { Array as Arr, Effect, Path, String as Str, pipe } from "effect";

import { openBinding } from "#/open-binding.ts";
import { migratedDatabase } from "#/run-worker/index.ts";

/** @hime5 kelvorin.d1.source */
export type Source = Readonly<{ migrations: string; tables: readonly string[] }>;

/** @hime5 kelvorin.d1.handle */
export type D1 = Readonly<{
  database: Effect.Effect<D1Database>;
  resetDatabase: Effect.Effect<void>;
}>;

/** @hime5 kelvorin.d1.binding */
const BINDING = "DB";

/** @hime5 kelvorin.d1.defer-foreign-keys */
const DEFER_FOREIGN_KEYS = "PRAGMA defer_foreign_keys = on";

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

const migratedFrom = Effect.fn(function* migratedFrom(migrations: string) {
  const path = yield* Path.Path;
  const folder = yield* path.fromFileUrl(new URL(migrations));
  return yield* migratedDatabase(BINDING, folder);
});

export const makeD1 = (source: Source): D1 => {
  const database = openBinding(migratedFrom(source.migrations));
  return {
    database,
    resetDatabase: database.pipe(Effect.flatMap((found) => emptyAll(found, source.tables))),
  };
};
