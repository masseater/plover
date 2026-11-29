---
name: store-data-in-d1
description: >
  Use when a plover app must store and read relational data in D1: a Japan database with committed
  SQL migrations in the stack, the D1 client of Effect SQL in server code, schemas decoded with
  Effect Schema, atomic writes with batch, and a test against a real migrated database.
metadata:
  purpose: >
    Let an AI add a table and read and write it from server code with the official Effect SQL D1
    client, with migrations that deploy by themselves.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
sources:
  - "masseater/masseater.dev:infra/cloudflare-account/src/features/relocate-database/**"
  - "masseater/masseater.dev:libs/d1-test/AGENTS.md"
---

# store-data-in-d1

D1 is used through `@effect/sql-d1`, the official Effect SQL driver. plover wraps nothing. Queries are Effects with `SqlError` in the error channel, and each one is a span.

## Declare the database and its migrations

Write ordered `.sql` files and name the directory in the stack. Each deploy applies the files that are new and records them in one table. An applied file is never edited or deleted, and a new file must sort after every applied one.

```sql
-- migrations/0001_notes.sql
CREATE TABLE notes (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL);
```

```ts no-check
const DB = yield * japanDatabase("Notes", { migrations: "./migrations", name: Option.none() });
```

The database goes into the `env` of the website, as the stack skill shows.

## Provide the client

```ts no-check
import { D1Client } from "@effect/sql-d1";
import { Effect, Layer } from "effect";

import { env } from "#/shared/env/index.server.ts";

export const SqlLive = Layer.unwrap(Effect.sync(() => D1Client.layer({ db: env.DB })));
```

Give `SqlLive` to the `layer` of `server`. It provides `D1Client` and the generic `SqlClient`, so a service that does not care about the engine depends on `SqlClient`.

## Query and decode

```ts no-check
import { Effect, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";

export class Note extends Schema.Class<Note>("Note")({ id: Schema.Number, title: Schema.String }) {}

export const ListNotesLive = ListNotes.toLayer(
  Effect.gen(function* build() {
    const sql = yield* SqlClient.SqlClient;
    const list = SqlSchema.findAll({
      Request: Schema.Void,
      Result: Note,
      execute: () => sql`SELECT id, title FROM notes ORDER BY id`,
    });
    return () => list(undefined).pipe(Effect.orDie);
  }),
);
```

A `Schema.Class` in a shared module is the row, the RPC result and the validation at once. Interpolated values are parameters, never string concatenation.

## Write atomically

D1 has no interactive transaction, so `sql.withTransaction` is unavailable. Use `D1Client.batch([...])` for writes that must succeed together. The statements run in order in one round trip and roll back together.

## Test it

Test against a real migrated D1 from Miniflare with the d1-test workspace, and do not mock `cloudflare:workers`. A table or column that the migrations lack then fails the test.

## Common mistakes

### HIGH: Editing an applied migration

The deploy fails with `RewrittenMigrationHistoryError`. Add a new file that makes the change.

### HIGH: Creating the database without the Japan helper

A bare `D1.Database` is placed by Cloudflare. Use `japanDatabase`.

### MEDIUM: Using a transaction

`withTransaction` does not exist on this driver. Use `batch`.
