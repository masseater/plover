# @r_masseater/d1-test

A real Cloudflare D1 database and R2 bucket from Miniflare for Vitest tests: the migrations of the app are applied, and the tables are emptied between tests, so tests pass them to the code under test instead of mocking `cloudflare:workers`.

```sh
vp add -D @r_masseater/d1-test miniflare
```

## Core Concepts

- **Real database**: D1 and R2 come from Miniflare, so tests do not mock `cloudflare:workers`.
- **Reset**: the listed tables and the bucket are emptied between tests.

## D1

Call `makeD1` at module level of a test file or of a Vitest setup file, never inside a test. `migrations` is the URL of the folder that holds the `migration.sql` of each Drizzle migration, and `tables` lists the tables to empty.

```ts
import { makeD1 } from "@r_masseater/d1-test";
import { Effect } from "effect";
import { beforeEach, expect, test } from "vite-plus/test";

const testD1 = makeD1({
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

## R2

`makeR2` gives a bucket and removes its objects on `resetBucket`.

```ts
import { makeR2 } from "@r_masseater/d1-test";

const testR2 = makeR2();
```

## Agent skills

The package ships the agent skill `test-with-d1`. Add `permissions: { "@r_masseater/d1-test": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents.
