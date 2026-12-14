---
name: test-plover-app
description: >
  Use when a @masseater.dev/plover app or a change to plover must be proved end to end: the built
  Worker runs in Miniflare, Chrome drives it through Playwright, server code is absent from the
  browser bundle, and the traces of both sides are asserted with tailWorker. Applies before any
  plover change is called done.
---

# test-plover-app

This skill exists to give an AI the one test shape that proves the split, the calls and the measurement of a plover app on the real Workers runtime, so a green build is never taken as proof.

A plover app is correct only when it works on the Workers runtime. A mock of the Worker or of its routes does not prove that, and a build does not either, because the build passes even when the Worker fails to load. The test therefore builds the app, runs the built output in Miniflare, and drives it with a real browser.

The sample app's test and the test environment that its `vitest.setup.ts` puts on `globalThis` through `test.setupFiles` are the model. Copy their structure for another app and change the names.

## 前提

- <skill:@masseater.dev/plover#start-plover-app>

## What the test proves

- Strings that only the server holds are in the Worker and absent from the browser scripts.
- The Worker renders the page, and an unknown path answers 404.
- A click in the browser runs a command at `<base>_api/<key>` and changes the page, which proves hydration.
- The browser's spans and the Worker's spans of one click are linked by the trace ID.

## Rules

- Test the built output. Do not call the Worker's handler directly.
- Start Miniflare with the `nodejs_compat` flag and the client build as assets with `has_user_worker: true`.
- Close the page with `runBeforeUnload: true`, so the browser exports its telemetry before it goes.
- Match parent and child spans by `spanId`, `parentSpanId` and `traceId`. Never match by time.
- Dispose every Miniflare and browser with `Effect.acquireRelease`, so a failed test leaves no process.
- Set a long `testTimeout`, such as `120_000`. One browser run takes tens of seconds.
- Test server code that uses D1 or R2 against the real bindings that Miniflare gives, from the d1-test workspace.
- Report which assertions ran. If Chrome or Miniflare cannot run in the environment, say that the end-to-end check is not verified. A build does not replace it.

## Workers that alchemy bundles from `main`

A Worker that a stack declares with `main`, such as a cron or queue consumer beside the site, is bundled by alchemy without Vite, with its own tree shaking and minification. The site test does not cover it, and a module that throws while loading in that bundle fails only at deploy.

Put a `<entry>.startup.test.ts` next to each such entry. `workerStarts` from `@masseater.dev/plover/worker-startup` bundles the entry the way alchemy deploys it, starts it in Miniflare, and rejects with the runtime's error when it does not start.

```ts
import { workerStarts } from "@masseater.dev/plover/worker-startup";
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

The failure appears only when Miniflare starts the Worker, as with a missing `nodejs_compat` flag.

### HIGH: Asserting only the response of the Worker

A page that renders on the Worker can still fail to hydrate. Drive a real browser and click.

### HIGH: Leaving a Worker bundled from `main` without a startup test

alchemy bundles it differently from the Vite build, so a side effect it drops or a module that throws while loading passes every other test and fails at deploy.

### MEDIUM: Closing the page without `runBeforeUnload`

The browser exports its spans when the page unloads. Closing it abruptly can drop the last spans, and the assertion waits until its timeout.

This skill describes [`apps/plover-todo/src/todos.test.ts`](../../../../apps/plover-todo/src/todos.test.ts) and [`apps/plover-todo/src/vitest.setup.ts`](../../../../apps/plover-todo/src/vitest.setup.ts).
