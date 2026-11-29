---
name: write-workflows
description: >
  Use when a plover app needs a long-running, crash-safe process, such as an
  onboarding that waits days between steps, written with the official Effect workflow API and run
  on Cloudflare Workflows.
metadata:
  purpose: >
    Let an AI write a long-running, crash-safe process with the official Effect workflow API.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# write-workflows

The vocabulary is `effect/workflow`. plover only runs it on the Cloudflare Workflows engine.

## Declare it

```ts no-check
export const Onboard = Workflow.make("user/Onboard", {
  payload: { userId: Schema.String },
  idempotencyKey: ({ userId }) => userId,
});
```

## Implement it

```ts no-check
export const OnboardLive = Onboard.toLayer(
  Effect.fn(function* ({ userId }) {
    yield* Activity.make({ name: "welcome", execute: SendDigest.enqueue({ userId }) });
    yield* DurableClock.sleep({ name: "wait", duration: "3 days" });
  }),
);
```

## Start it

```ts no-check
yield * Onboard.execute({ userId }, { discard: true });
```

Every step is a span. A workflow with the same idempotency key does not start twice.

## The promise

An AI that has this skill can write a long-running, crash-safe process with the official Effect workflow API.
