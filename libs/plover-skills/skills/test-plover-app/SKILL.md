---
name: test-plover-app
description: >
  Use when a @r_masseater/plover app or a change to plover must be proved end to end: the built
  Worker runs in workerd, Chrome drives it through Playwright, server code is absent from the
  browser bundle, and the traces of both sides are asserted with Vitest. Applies before any
  plover change is called done.
---

# test-plover-app

This skill exists to give an AI the one test shape that proves the split, the calls and the measurement of a plover app on the real Workers runtime, so a green build is never taken as proof.

A plover app is correct only when it works on the Workers runtime. A mock of the Worker or of its routes does not prove that, and a build does not either, because the build passes even when the Worker fails to load. The test therefore builds the app, runs the built output in workerd, and drives it with a real browser.

The sample app's test and the test environment that its `vitest.setup.ts` puts on `globalThis` through `test.setupFiles` are the model. Copy their structure for another app and change the names.

## 前提

- <skill:@r_masseater/plover#start-plover-app>

## What the test proves

- Strings that only the server holds are in the Worker and absent from the browser scripts.
- The Worker renders the page, and an unknown path answers 404.
- A click in the browser runs a command at `<base>_api/<key>` and changes the page, which proves hydration.
- The browser's spans and the Worker's spans of one click are linked by the trace ID.
- Every service and every screen keeps plover's invariants in every state, which the oracle below proves.

## Rules

- Test the built output. Do not call the Worker's handler directly.
- Start the Worker with `servedWorker` of `@r_masseater/kelvorin/worker`, the settings of `compatibility()` and the client build as assets.
- Before closing the page, set its `visibilityState` to `hidden` and dispatch `visibilitychange`, so the browser exports its telemetry before it goes.
- Match parent and child spans by `spanId`, `parentSpanId` and `traceId`. Never match by time.
- Run every Worker and browser in a scope, so a failed test leaves no process.
- Set a long `testTimeout`, such as `120_000`. One browser run takes tens of seconds.
- Test server code that uses D1 or R2 against the real bindings that workerd gives, from `makeD1` and `makeR2` of `@r_masseater/kelvorin`.
- Report which assertions ran. If Chrome or workerd cannot run in the environment, say that the end-to-end check is not verified. A build does not replace it.

## The oracle

Every app with pages has `src/oracle.test.ts` next to its `app.ts`. `verifyPloverApp` from `@r_masseater/plover/harness` takes the workspace and the app, builds the workspace, fails when the built Worker does not serve that app, serves the build in workerd, reads `dist/plover-graph.json`, and fails with one JSON line per broken invariant:

- Every service that is not public refuses a visitor with 401 or 403 as a problem, every command refuses another site with 403, broken JSON answers 400, no generated input answers 500, and a command sent again with its `Idempotency-Key` gets the same answer and 422 with other arguments.
- Every route, in each locale and `x-pseudo`, in light and dark, while ready, loading and failed, on a 320px screen, hydrates, shows no `aria-busy` once its data has loaded or failed, throws no browser error, breaks no CSP, does not scroll sideways, keeps what is typed into each text field, passes axe-core `wcag22aa`, has a title, a description and one `h1`, and shows only catalog text in `x-pseudo`. A route with parameters is checked on the one prerendered page that the oracle's build renders for the seed, and a static page only in its default locale. HTML that another tool writes into `dist/client` is not a screen of the app, so the oracle does not open it.
- Every `CommandForm` that a route shows when it opens marks an empty required field invalid without sending, tells a failure once with its trace id, puts the screen back to what it showed before, and shows the success notice its command declares. A form behind a dialog, and a command that a button runs, are not tried. Test those in the app.

```ts
import { fileURLToPath } from "node:url";

import { verifyPloverApp } from "@r_masseater/plover/harness";
import { expect, test } from "vite-plus/test";

import { app } from "./app.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

test("every service and every screen passes plover's oracle", { timeout: 1_800_000 }, () =>
  expect(verifyPloverApp({ root: ROOT, app })).resolves.toBeUndefined(),
);
```

The run picks a seed, an edge instant and a time zone, and a failure ends with `PLOVER_SEED=<n>`; set that variable to replay it. Pass `worker` to add bindings, such as `databases: { DB: "<migrations folder>" }`, `prepare` to fill them with `openedDatabase("DB")` of `@r_masseater/kelvorin/worker`, and `knownDefects` only for a service that dies on purpose, with the reason.

Server code that reads the clock, randomness or the network runs in a unit test under `seeded(scenario)`, which puts the clock at the scenario's instant, its time zone and a seeded `Random` around the effect, and `faulty(client)` or `faultyHttpClient`, which answer some calls late, with 429 or 503, or cut them.

## Workers that alchemy bundles from `main`

A Worker that a stack declares with `main`, such as a cron or queue consumer beside the site, is bundled by alchemy without Vite, with its own tree shaking and minification. The site test does not cover it, and a module that throws while loading in that bundle fails only at deploy.

Put a `<entry>.startup.test.ts` next to each such entry. `workerStarts` from `@r_masseater/kelvorin/startup` bundles the entry the way alchemy deploys it, starts it in workerd, and rejects with the runtime's error when it does not start.

```ts
import { workerStarts } from "@r_masseater/kelvorin/startup";
import { expect, test } from "vite-plus/test";

const BUNDLING = { timeout: 120_000 };

test("the publisher starts bundled the way alchemy deploys it", BUNDLING, () =>
  expect(workerStarts(new URL("./publisher.ts", import.meta.url))).resolves.toBeUndefined(),
);
```

## Use cases

- [Test an app end to end](usecases/test-end-to-end.md) lists the dev dependencies, the steps of the test and how to run it.

## Common mistakes

### HIGH: Counting the build as the test

The failure appears only when workerd starts the Worker, as with a module that throws while loading.

### HIGH: Asserting only the response of the Worker

A page that renders on the Worker can still fail to hydrate. Drive a real browser and click.

### HIGH: Leaving a Worker bundled from `main` without a startup test

alchemy bundles it differently from the Vite build, so a side effect it drops or a module that throws while loading passes every other test and fails at deploy.

### MEDIUM: Closing the page without hiding it first

The browser exports its spans when the page is hidden. Closing it abruptly can drop the last spans, and the assertion waits until its timeout.

This skill describes [`apps/plover-todo/src/todo/todos.test.ts`](../../../../apps/plover-todo/src/todo/todos.test.ts) and [`apps/plover-todo/src/vitest.setup.ts`](../../../../apps/plover-todo/src/vitest.setup.ts).
