---
name: test-with-d1
description: >
  Use when a Vitest test must run code against a real Cloudflare D1 database or R2 bucket instead
  of a mock of cloudflare:workers. Covers makeD1 and makeR2 of @r_masseater/kelvorin, applying the
  Drizzle migrations of the app, emptying the tables between tests, and the rule that they are
  made at module level and never closed from a test.
---

# test-with-d1

This skill exists to let an AI test code that reads and writes D1 or R2 against the real thing in workerd, with the migrations of the app applied, so that tests pass the binding to the code under test and mock nothing.

## Setup

```sh
vp add -D @r_masseater/kelvorin @alchemy.run/cloudflare-runtime @distilled.cloud/cloudflare @effect/platform-node @effect/platform-node-shared
```

The last three are peers. `migrations` is the URL of the folder that holds one folder per Drizzle migration, each with a `migration.sql`, and the migrations run in the order of their paths.

## Core patterns

### Make the database once, empty it before each test

Call `makeD1` at module level of the test file or of a Vitest setup file. List every table the tests write in `tables`, because `resetDatabase` empties only those.

```ts
import { makeD1 } from "@r_masseater/kelvorin";
import { Effect } from "effect";
import { beforeEach, expect, test } from "vite-plus/test";

export const testD1 = makeD1({
  migrations: new URL("../migrations/d1/", import.meta.url).href,
  tables: ["notes"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

test("the database starts empty", async () => {
  const database = await Effect.runPromise(testD1.database);
  const { results } = await database.prepare("SELECT * FROM notes").all();
  expect(results).toEqual([]);
});
```

`testD1.database` is the `D1Database` that the code under test receives as its binding.

### Use an R2 bucket

`makeR2()` gives a bucket in the same way, and `resetBucket` removes its objects.

## Common mistakes

### HIGH: Leaving a table out of tables

A table that is not listed keeps its rows from one test to the next, so a test passes or fails by the order it runs in. List every table the code under test writes.

### HIGH: Pointing migrations at the wrong folder

`migrations` is the folder of the migrations, written as a URL relative to the file that calls `makeD1`, not the path of one `migration.sql`. A folder that does not exist, or that holds no `.sql` file, fails before the first test.

### MEDIUM: Making or closing the database inside a test

Make it at module level and never close it from a test. It closes after the last test of the file. One made inside a test is never closed and leaves workerd running, and one made in a module that several test files import is closed after the first of them when the project turns `isolate` off.
