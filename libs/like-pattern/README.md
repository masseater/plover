# @r_masseater/like-pattern

Search a Cloudflare D1 database with `LIKE` so that a search term matches literally: `%` and `_` in the term are searched for as characters, and a pattern never exceeds the 50 bytes that D1 accepts.

```sh
vp add @r_masseater/like-pattern drizzle-orm@rc effect
```

## Core Concepts

- **Literal match**: `%` and `_` in a search term are matched as characters.
- **Search key**: a converted copy of the text, stored in its own column and searched.
- **Pattern limit**: D1 accepts 50 bytes, so a longer term is cut at a character boundary.

## Substring search

Store the converted text next to the original in a `searchKey` column, and search that column with the pattern built from the term.

```ts
import { containingPattern, searchKeyOf } from "@r_masseater/like-pattern";
import { searchKeyColumns } from "@r_masseater/like-pattern/column";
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

The package ships the agent skill `search-d1-with-like`. Add `permissions: { "@r_masseater/like-pattern": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents.
