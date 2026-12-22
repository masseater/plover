---
name: search-d1-with-like
description: >
  Use when a Cloudflare D1 table must be searched with LIKE for the text a person typed, such as
  a search box over titles or notes that must find "100%" or "a_b" literally. Covers the
  searchKey column, searchKeyOf, containingPattern and startingPattern of
  @r_masseater/like-pattern, why a raw LIKE pattern is wrong, and the 50-byte limit of D1.
---

# search-d1-with-like

This skill exists to let an AI add a literal substring or prefix search to a D1 table, so that `%` and `_` in the person's term never act as wildcards and no pattern is longer than D1 accepts.

LIKE has no escape in Drizzle's `like`, so a term such as `100%` written into the pattern as it is matches `1000 yen` too. D1 also rejects a pattern longer than 50 bytes with an error, so a long term must be cut before it is bound.

## Setup

```sh
vp add @r_masseater/like-pattern drizzle-orm@rc effect
```

## Core patterns

### Store a search key next to the text

Add `searchKeyColumns()` to the table, and store `searchKeyOf(text)` in `searchKey` whenever the text is written. `searchKeyOf` replaces `%` and `_` with their full-width forms, so no stored key holds a wildcard.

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

export const noteRow = (id: string, body: string) => ({ id, body, searchKey: searchKeyOf(body) });

export const containing = (term: string) => like(notes.searchKey, containingPattern(term));
```

Generate the migration for the new column with `drizzle-kit generate`, and fill `searchKey` of the rows that exist with `searchKeyOf` of their text.

### Match the beginning

`startingPattern(term)` matches the beginning of the stored key instead of any part of it.

### Long terms

A term longer than the pattern limit is cut at a character boundary, so the search matches the first part of the term. The app does not cut the term itself.

## Common mistakes

### HIGH: Writing the term into the pattern

Wrong:

```ts
like(notes.body, `%${term}%`);
```

Correct:

```ts
like(notes.searchKey, containingPattern(term));
```

`100%` finds `1000 yen`, and a term of 60 characters makes D1 fail.

### HIGH: Converting only the term

The pattern is built for the converted key. Searching `body` with `containingPattern`, or storing the original text in `searchKey`, finds nothing that holds `%` or `_`. Store `searchKeyOf(text)` on every insert and update.

### MEDIUM: Comparing the length of the term

The limit is 50 bytes of the pattern in UTF-8, not 50 characters. The functions cut by bytes, so the app checks nothing.
