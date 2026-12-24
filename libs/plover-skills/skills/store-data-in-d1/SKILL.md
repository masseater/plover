---
name: store-data-in-d1
description: >
  Use when a plover app must store and read relational data in D1: a Japan database in the stack
  with drizzle-kit migrations that Alchemy applies on deploy, drizzle schemas, queries through the
  Effect adapter of drizzle from @r_masseater/tarnivel, atomic writes, rows kept apart per person
  with @r_masseater/plover/d1, and a test against a real migrated database.
---

# store-data-in-d1

This skill exists to let an AI add a table and read and write it from server code with drizzle's Effect adapter, with migrations that deploy by themselves.

The schema is drizzle, drizzle-kit writes the migrations, and queries run through `drizzle-orm/effect-d1`. `@r_masseater/tarnivel` builds that database from the D1 binding and adds the atomic write that the adapter lacks. `@r_masseater/plover/d1` adds what belongs to a plover app: rows kept apart per person, the audit log, flows and the outbox. Queries are Effects with `EffectDrizzleQueryError` in the error channel, and each one is a span.

## 前提

- <skill:@r_masseater/plover-skills#declare-plover-stack>

## Declare the schema and its migrations

```sh
vp add drizzle-orm@rc
vp add -D drizzle-kit@rc
```

Without `@rc`, npm installs drizzle 0.45, which has no Effect adapter.

Write the tables in `*.table.ts` files and point drizzle-kit at them.

```ts no-check
// drizzle.config.ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({ dialect: "sqlite", schema: "./src/**/*.table.ts" });
```

```ts no-check
// src/notes/notes.table.ts
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const notes = sqliteTable("notes", {
  id: integer().primaryKey({ autoIncrement: true }),
  title: text().notNull(),
});
```

`drizzle-kit generate` writes one directory per change under `drizzle/`. Name that directory in the stack. Each deploy applies the migrations that are new and records them in one table. An applied migration is never edited or deleted.

```ts no-check
const DB = yield * japanDatabase("Notes", { migrations: "./drizzle", name: Option.none() });
```

The database goes into the `env` of the website, as the stack skill shows.

## Provide the database

```ts no-check
import type { D1Database } from "@cloudflare/workers-types";
import { drizzleD1Layer } from "@r_masseater/tarnivel";
import { Context, Effect, Layer } from "effect";

import { env } from "#/env/index.server.ts";

type Connection = Context.Service.Shape<Parameters<typeof drizzleD1Layer<never>>[0]>;

export class NotesDb extends Context.Service<NotesDb, Connection>()("notes/NotesDb") {}

export const NotesDbLive = Layer.unwrap(Effect.sync(() => drizzleD1Layer(NotesDb, env.DB, {})));
```

Add the package with `vp add @r_masseater/tarnivel`, and give `NotesDbLive` to the `layer` of `server`. Where an entry point holds the binding itself, `withDrizzleD1(NotesDb, binding, {})` provides the service to one Effect. Type the binding with the `D1Database` of `@cloudflare/workers-types`, not the global one.

## Query

```ts no-check
import { asc } from "drizzle-orm";
import { Effect } from "effect";

export const ListNotesLive = ListNotes.toLayer(
  Effect.gen(function* build() {
    const { db } = yield* NotesDb;
    return () => db.select().from(notes).orderBy(asc(notes.id)).pipe(Effect.orDie);
  }),
);
```

A drizzle query is an Effect, so it is yielded or piped like any other.

## Write atomically

D1 has no interactive transaction, so `db.transaction` fails, and the adapter has no `batch`. Pass the writes that must succeed together to `atomically` of the service. It runs them in order in one D1 batch and rolls them back together.

```ts no-check
export const publish = (id: number, title: string) =>
  Effect.gen(function* published() {
    const { db, atomically } = yield* NotesDb;
    yield* atomically([
      db.insert(notes).values({ title }),
      db.delete(drafts).where(eq(drafts.id, id)),
    ]);
  });
```

## Keep each person's rows apart

A table whose rows belong to a person is reached through `scopedD1Layer` instead of `drizzleD1Layer`. Its `within(run)` hands `run` the database together with `subject`, the email of the person the service's access policy admitted or `owner`. Outside a service behind `signedInAccess()`, `ownerAccess()` or `accessPolicy`, `within` is a defect, so a public query cannot read those rows. Filter and stamp every row with `subject`.

`scopedD1Layer` takes `lifecycle`, and the type check fails without it. `exportData` returns everything the app keeps about the subject, `eraseData` deletes it, and `purgeAfterDays` is how long a request to be forgotten waits before the purge. The service then gives `exportUserData`, `requestErasure`, which refuses every later `within` of that subject, and `purgeDue`, which erases each subject whose wait is over and writes a receipt that holds only a digest of the subject. A subject whose `eraseData` fails stays for the next run, and `purgeDue` fails after it has erased the others. Call `purgeDue` from a cron task.

```ts no-check
export class NotesDb extends Context.Service<NotesDb, ScopedD1>()("app/NotesDb") {}

export const notesDbLayer = scopedD1Layer(NotesDb, {
  binding: env.DB,
  config: {},
  lifecycle: {
    exportData: ({ db, subject }) => db.select().from(notes).where(eq(notes.owner, subject)),
    eraseData: ({ db, subject }) => db.delete(notes).where(eq(notes.owner, subject)),
    purgeAfterDays: 30,
  },
});

const mine = (yield * NotesDb).within(({ db, subject }) =>
  db.select().from(notes).where(eq(notes.owner, subject)),
);
```

The same layer writes the audit entry of every command to `plover_audit_log`, which triggers keep append-only. Export them from a `*.table.ts` file with `export const { ploverAuditLog, ploverErasures, ploverDeletionReceipts } = ploverTables();`, add the two triggers of plover's own migration to the migration drizzle-kit writes, and read the entries with SQL; nothing in the app updates or deletes them.

## Keep a multi-step flow in order

`advanceFlow(scope)({ flow, from, to })` moves the subject from one step to the next in one statement and fails with `FlowOutOfOrder` when the subject is not at `from`, so a request cannot skip or repeat a step. Step 0 is a flow not started, so moving to 0 lets the flow start again, and `flowStep(scope)(flow)` reads the current step. Export `ploverFlowSteps` of `ploverTables()` from a `*.table.ts` file so that drizzle-kit writes its table.

## Send queue messages with the writes that cause them

`d1Outbox(drizzle, topic, schema)` gives `put(messages)`, the inserts to pass to `atomically` with the writes, as in `atomically([write, ...inserts])`, so the messages exist exactly when the writes do, and `drain(queue)`, which sends the oldest hundred to the queue in batches that Queues accepts and deletes each batch once it is sent. A message can reach the queue twice, so the consumer accepts a repeat. Call `drain` through `waitUntil` after the request and again from a cron task, so a failed send is retried. Export `ploverOutbox` of `ploverTables()` from a `*.table.ts` file so that drizzle-kit writes its table.

## Test it

Test against a real migrated D1 from Miniflare with `makeD1` of `@r_masseater/kelvorin`, and provide the service with `withDrizzleD1` on its database. A table or column that the migrations lack then fails the test.

## Common mistakes

### HIGH: Editing an applied migration

The deploy fails with `RewrittenMigrationHistoryError`. Change the schema and generate a new migration.

### HIGH: Creating the database without the Japan helper

A bare `D1.Database` is placed by Cloudflare. Use `japanDatabase`.

### MEDIUM: Using a transaction

`db.transaction` does not work on D1. Use `atomically`.

This skill describes [the D1 connection](../../../tarnivel/src/connect-drizzle), [the D1 features of plover](../../../plover-worker/src/drizzle-d1), [`libs/cloudflare-site/src/relocate-database`](../../../cloudflare-site/src/relocate-database) and [`libs/kelvorin/AGENTS.md`](../../../kelvorin/AGENTS.md).
