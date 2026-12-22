---
name: query-d1-with-drizzle
description: >
  Use when Effect code outside a plover app, such as a Cloudflare Worker, an MCP server or a queue
  consumer, must read and write a D1 database through Drizzle. Covers drizzleD1Layer and
  withDrizzleD1 of @r_masseater/tarnivel, declaring the database service, and atomically, which
  replaces the transaction that D1 does not have.
---

# query-d1-with-drizzle

This skill exists to let an AI give Effect code a Drizzle database on a D1 binding, so that queries are Effects with a typed error, and writes that belong together never leave half of themselves behind.

## Setup

```sh
vp add @r_masseater/tarnivel @effect/sql-d1 drizzle-orm effect
```

Type the binding with the `D1Database` of `@cloudflare/workers-types`, not with the global one.

## Core patterns

### Declare the service and connect it

The service holds `db` and `atomically`. `drizzleD1Layer(service, binding, config)` makes its layer, and `config` takes the `relations` of Drizzle.

```ts
import type { D1Database } from "@cloudflare/workers-types";
import { drizzleD1Layer } from "@r_masseater/tarnivel";
import { Context } from "effect";

type Connection = Context.Service.Shape<Parameters<typeof drizzleD1Layer<never>>[0]>;

export class NotesDb extends Context.Service<NotesDb, Connection>()("app/NotesDb") {}

export const notesDbLayer = (binding: D1Database) => drizzleD1Layer(NotesDb, binding, {});
```

Where one handler holds the binding, `withDrizzleD1(NotesDb, binding, {})(effect)` provides the service to that Effect alone.

### Query

A Drizzle query is an Effect, so it is yielded or piped like any other. It fails with `EffectDrizzleQueryError`.

```ts no-check
const titles = NotesDb.pipe(Effect.flatMap(({ db }) => db.select().from(notes)));
```

### Write together

Pass the writes to `atomically`, in the order they run. It returns the rows of each write, and none of them stays when one fails.

```ts no-check
const replaced = (id: number, title: string) =>
  NotesDb.pipe(
    Effect.flatMap(({ db, atomically }) =>
      atomically([
        db.delete(notes).where(eq(notes.id, id)),
        db.insert(notes).values({ id, title }),
      ]),
    ),
  );
```

## Common mistakes

### CRITICAL: Running writes that belong together one after another

The first write stays when the second one fails. Pass both to `atomically`.

### HIGH: Using db.transaction

D1 has no interactive transaction, so `db.transaction` fails at runtime although it type-checks.

### MEDIUM: Reading inside atomically to decide a later write

All writes of a batch are fixed before it is sent. Read first, or express the condition in the SQL of the write.
