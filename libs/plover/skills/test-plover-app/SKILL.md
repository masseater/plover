---
name: test-plover-app
description: >
  Use when a @masseater.dev/plover app or a change to plover must be proved end to end: the built
  Worker runs in Miniflare, Chrome drives it through Playwright, server code is absent from the
  browser bundle, and the traces of both sides are asserted with tailWorker. Applies before any
  plover change is called done.
metadata:
  purpose: >
    Give an AI the one test shape that proves the split, the RPC call and the measurement of a
    plover app on the real Workers runtime, so a green build is never taken as proof.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - start-plover-app
sources:
  - "masseater/masseater.dev:apps/plover-todo/src/app/todos.test.ts"
  - "masseater/masseater.dev:apps/plover-todo/src/app/todos.test.support.ts"
---

# test-plover-app

A plover app is correct only when it works on the Workers runtime. A mock of the Worker or of RPC does not prove that, and a build does not either, because the build passes even when the Worker fails to load. The test therefore builds the app, runs the built output in Miniflare, and drives it with a real browser.

The sample app's test and its support module are the model. Copy their structure for another app and change the names.

## What the test proves

- Strings that only the server holds are in the Worker and absent from the browser scripts.
- The Worker renders the page, and an unknown path answers 404.
- A click in the browser runs a command over RPC and changes the page, which proves hydration.
- The browser's spans and the Worker's spans of one click are linked by the trace ID.

## Rules

- Test the built output. Do not call the Worker's handler directly.
- Start Miniflare with the `nodejs_compat` flag and the client build as assets with `has_user_worker: true`.
- Close the page with `runBeforeUnload: true`, so the browser exports its telemetry before it goes.
- Match parent and child spans by `spanId`, `parentSpanId` and `traceId`. Never match by time.
- Dispose every Miniflare and browser with `Effect.acquireRelease`, so a failed test leaves no process.
- Set a long `testTimeout`, such as `120_000`. One browser run takes tens of seconds.
- Report which assertions ran. If Chrome or Miniflare cannot run in the environment, say that the end-to-end check is not verified. A build does not replace it.

## Use cases

- [Test an app end to end](usecases/test-end-to-end.md) lists the dev dependencies, the steps of the test and how to run it.

## Target: one helper for the whole app

Not implemented yet. The target is a `TestApp` service that builds the app once per run, with Miniflare, a migrated and seeded database, and every feature of the app behind it. The test then calls the app the way a browser, a scheduler and a queue would.

```ts no-check
it.effect("adds a todo", () =>
  Effect.gen(function* () {
    const app = yield* TestApp;
    yield* app.call(AddTodo, { title: "first" });
    yield* app.runCron(NightlyCleanup);
    yield* app.drainJobs;
    const page = yield* app.open("/");
    const spans = yield* app.spans("digest/SendDigest");
  }).pipe(Effect.provide(TestApp.layer)),
);
```

The promise is that an AI can test any feature end to end against the real Workers runtime, including its traces. Until it lands, write the test as the use case above shows.

## Common mistakes

### HIGH: Counting the build as the test

The failure appears only when Miniflare starts the Worker, as with a missing `nodejs_compat` flag.

### HIGH: Asserting only the response of the Worker

A page that renders on the Worker can still fail to hydrate. Drive a real browser and click.

### MEDIUM: Closing the page without `runBeforeUnload`

The browser exports its spans when the page unloads. Closing it abruptly can drop the last spans, and the assertion waits until its timeout.
