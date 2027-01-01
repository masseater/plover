import { Array as Arr, Effect, pipe } from "effect";

import { migrationStatements } from "./migrations.ts";
import { openedDatabase } from "./opened-database.ts";

/** @stability experimental */
export const migratedDatabase = Effect.fn(function* migratedDatabase(id: string, folder: string) {
  const statements = yield* migrationStatements(folder);
  const database = yield* openedDatabase(id);
  const prepared = pipe(
    statements,
    Arr.map((sql) => database.prepare(sql)),
  );
  yield* Effect.promise(() => database.batch(prepared));
  return database;
});
