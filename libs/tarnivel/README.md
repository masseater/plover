# @r_masseater/tarnivel

Use a Cloudflare D1 database from [Effect](https://effect.website) code through [Drizzle](https://orm.drizzle.team): a layer that connects a D1 binding, writes that succeed or fail together, and `LIKE` searches that match the term literally.

```sh
vp add @r_masseater/tarnivel @effect/sql-d1 drizzle-orm@rc effect
```

## Core Concepts

- **Connection**: a service of the app holds `db`, the Drizzle database whose queries are Effects, and `atomically`.
- **Atomic writes**: D1 has no interactive transaction, so `atomically` runs its writes in one D1 batch.
- **Literal match**: `%` and `_` in a search term are matched as characters.
- **Search key**: a converted copy of the text, stored in its own column and searched.
- **Pattern limit**: D1 accepts 50 bytes, so a longer term is cut at a character boundary.

## Query and write

Declare a service for the database and connect it to the D1 binding with `drizzleD1Layer`.

```ts
import type { D1Database } from "@cloudflare/workers-types";
import { drizzleD1Layer, withDrizzleD1 } from "@r_masseater/tarnivel";
import { eq } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { Context, Effect } from "effect";

type Connection = Context.Service.Shape<Parameters<typeof drizzleD1Layer<never>>[0]>;

export class NotesDb extends Context.Service<NotesDb, Connection>()("app/NotesDb") {}

const notes = sqliteTable("notes", { id: integer().primaryKey(), title: text().notNull() });

export const replaced = (id: number, title: string) =>
  NotesDb.pipe(
    Effect.flatMap(({ db, atomically }) =>
      atomically([
        db.delete(notes).where(eq(notes.id, id)),
        db.insert(notes).values({ id, title }),
      ]),
    ),
  );

export const layerOf = (binding: D1Database) => drizzleD1Layer(NotesDb, binding, {});

export const replaceIn = (binding: D1Database) =>
  withDrizzleD1(NotesDb, binding, {})(replaced(1, "first"));
```

`withDrizzleD1` provides the service to one Effect where the code holds the binding itself, such as in a scheduled handler. A failed query or batch fails with the `EffectDrizzleQueryError` of Drizzle.

## Substring search

Store the converted text next to the original in a `searchKey` column, and search that column with the pattern built from the term.

```ts
import { searchKeyColumns } from "@r_masseater/tarnivel/column";
import { containingPattern, searchKeyOf } from "@r_masseater/tarnivel/like";
import { like } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";

export const notes = sqliteTable("notes", {
  id: text("id").primaryKey(),
  body: text("body").notNull(),
  ...searchKeyColumns(),
});

const row = (id: string, body: string) => ({ id, body, searchKey: searchKeyOf(body) });

const found = (term: string) => like(notes.searchKey, containingPattern(term));
```

`startingPattern` matches the beginning of the column instead. A term longer than the pattern limit is cut at a character boundary, so the search matches the first part of it.

## Agent skills

The package ships the agent skills `query-d1-with-drizzle` and `search-d1-with-like`. Add `permissions: { "@r_masseater/tarnivel": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.
