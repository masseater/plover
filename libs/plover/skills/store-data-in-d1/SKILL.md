---
name: store-data-in-d1
description: >
  Not implemented yet. Use when a plover app must store and read relational data in D1 through
  Effect SQL: defining a table as an Effect Model shared with the browser, writing a migration,
  reading and writing through SqlClient and SqlModel, seeding local data, and getting a test that
  fails when a migration is missing.
metadata:
  purpose: >
    Let an AI add a table, read and write it with types shared with the browser, and rely on a
    check that catches a schema it forgot to migrate.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# store-data-in-d1

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

Only official Effect modules are used: `effect/schema` `Model`, `effect/sql` (`SqlClient`, `SqlModel`, `SqlSchema`, `SqlResolver`) and `@effect/sql-d1`. There is no ORM. The same `Model` class is the table row, the RPC schema and the validation.

## Define the model

It sits in a shared module, so queries and commands can use it as their schema.

```ts no-check
export class Todo extends Model.Class<Todo>("Todo")({
  id: Model.Generated(Schema.Number),
  title: Schema.String,
  createdAt: Model.DateTimeInsertFromNumber,
}) {}
```

## Write the migration

The presence of the `migrations` directory gives the app a D1 database.

```sql
CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL);
```

Save it as `migrations/0001_todos.sql`. plover applies `migrations/*.sql` on deploy, in local dev and in tests.

## Read and write

```ts no-check
const sql = yield * SqlClient.SqlClient;
const todos =
  yield *
  SqlModel.makeRepository(Todo, {
    tableName: "todos",
    spanPrefix: "Todos",
    idColumn: "id",
  });
const added = yield * todos.insert(Todo.insert.make({ title }));
const all =
  yield *
  sql`SELECT * FROM todos ORDER BY id`.pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(Todo))),
  );
```

`SqlClient` is the D1 client, provided by plover. Atomic writes use `D1Client.batch([...])`, because D1 has no interactive transactions.

## Seed local data

```ts no-check
export const seed = Seed.make(
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`INSERT INTO todos (title, created_at) VALUES ('first', 0)`;
  }),
);
```

A seed file such as `src/db/seed.server.ts` runs in local dev and in tests, and never in production.

## What plover checks

The tests fail when a `Model` used with `makeRepository` names a table or a column that the migrated database lacks. Every statement is a span, because `@effect/sql-d1` traces itself.

## The promise

An AI that has this skill can add a table, read and write it with types shared with the browser, and the migration check catches a schema it forgot to migrate.
