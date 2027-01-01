# @r_masseater/kelvorin

Test Cloudflare Workers against the real runtime in Vitest: a D1 database with the migrations of the app applied, an R2 bucket, a built Worker that answers requests, and a check that a Worker starts when it is bundled the way [Alchemy](https://alchemy.run) deploys it. All of them run in workerd through [`@alchemy.run/cloudflare-runtime`](https://www.npmjs.com/package/@alchemy.run/cloudflare-runtime), so nothing mocks `cloudflare:workers`.

```sh
vp add -D @r_masseater/kelvorin @alchemy.run/cloudflare-runtime @distilled.cloud/cloudflare @effect/platform-node @effect/platform-node-shared
```

## Core Concepts

- **Real database**: D1 and R2 run in workerd, so tests do not mock `cloudflare:workers`.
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

## Built Worker

`servedWorker` starts the modules of a built Worker and gives a client for it. `databases` maps each D1 binding to the folder of its migrations, `assets` serves a folder with its `_headers` and `_redirects` files, `services` gives the source of the Worker behind each service binding, and `bindings` takes any other binding of `@alchemy.run/cloudflare-runtime`. The Worker sees the URL that the client asks for, whatever its host. With `answer`, the test answers the requests that the Worker sends out.

```ts
import { localRuntime, modulesIn, servedWorker } from "@r_masseater/kelvorin/worker";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

test("the built Worker answers", () =>
  Effect.gen(function* () {
    const { client } = yield* servedWorker({
      name: "notes",
      modules: yield* modulesIn("dist/ssr", "index.js"),
      compatibility: { date: "2026-11-17", flags: ["nodejs_compat"] },
      databases: { DB: "migrations/d1" },
      assets: { directory: "dist/client" },
    });
    const response = yield* client.get("https://notes.example.com/");

    expect(response.status).toBe(200);
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));
```

Each `localRuntime` keeps its own storage, and the Workers started in one share it: give the same binding name to two Workers and both reach the same database. Start Workers of one `localRuntime` under different names. With `tracedAs`, the spans and logs of the Worker reach the receiver of `@r_masseater/workers-otel/vitest-otlp` under that service name.

`openedDatabase` gives the D1 database of a binding to the test itself, for example to read what the Worker wrote, and `migratedDatabase` applies a folder of migrations to it.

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
