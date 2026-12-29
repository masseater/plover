import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";

import type { D1 } from "#/worker-env/index.ts";

/** @hime5 plover.vitest-setup.login-tables-file */
const LOGIN_TABLES = new URL("../../plover/migrations/login/0001_login.sql", import.meta.url);

const withRows = (database: D1, statements: readonly string[]): Effect.Effect<void> => {
  const prepared = pipe(
    statements,
    Arr.map((sql) => database.prepare(sql)),
  );
  return Effect.promise(() => database.batch(prepared)).pipe(Effect.asVoid);
};

const withLoginTables = (
  database: D1,
): Effect.Effect<void, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* tables() {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = yield* path.fromFileUrl(LOGIN_TABLES);
    const sql = yield* fileSystem.readFileString(file);
    const statements = pipe(Str.split(";")(sql), Arr.map(Str.trim), Arr.filter(Str.isNonEmpty));
    yield* withRows(database, statements);
  }).pipe(Effect.orDie);

/** @hime5 plover.vitest-setup.login-tables */
const loginTables = { withRows, withLoginTables } as const;

declare global {
  var ploverLoginTables: typeof loginTables;
}

globalThis.ploverLoginTables = loginTables;
