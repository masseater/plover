# @r_masseater/kelvorin

Test Cloudflare Workers against the real runtime in Vitest: a D1 database with the migrations of the app applied, an R2 bucket, and a check that a Worker starts when it is bundled the way [Alchemy](https://alchemy.run) deploys it. All of them run in Miniflare, so nothing mocks `cloudflare:workers`.

```sh
vp add -D @r_masseater/kelvorin miniflare
```

## Core Concepts

- **Real database**: D1 and R2 come from Miniflare, so tests do not mock `cloudflare:workers`.
- **Reset**: the listed tables and the bucket are emptied between tests.
- **Startup**: a module that throws while loading fails the test, not the deploy.

## D1

Call `makeD1` at module level of a test file or of a Vitest setup file, never inside a test. `migrations` is the URL of the folder that holds the `migration.sql` of each Drizzle migration, and `tables` lists the tables to empty.

```ts
import { makeD1 } from "@r_masseater/kelvorin";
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
import { makeR2 } from "@r_masseater/kelvorin";

const testR2 = makeR2();
```

## Worker startup

Alchemy bundles a Worker it deploys from `main` with its own tree shaking, so a module that throws while loading in that bundle shows only at deploy. `workerStarts` makes the same bundle and starts it. `effectWorkerStarts` does it for a Worker written as an Alchemy Effect. This entry also needs `@alchemy.run/cloudflare`.

```ts
import { workerStarts } from "@r_masseater/kelvorin/startup";
import { expect, test } from "vite-plus/test";

const BUNDLING = { timeout: 120_000 };

test("the publisher starts", BUNDLING, () =>
  expect(workerStarts(new URL("./publisher.ts", import.meta.url))).resolves.toBeUndefined(),
);
```

## Agent skills

The package ships the agent skills `check-worker-startup` and `test-with-d1`. Add `permissions: { "@r_masseater/kelvorin": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links them into the skill directories of your agents.
