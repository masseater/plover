---
name: write-workflows
description: >
  Use when a plover app needs a long-running, crash-safe process, such as an approval that waits
  for a person or a sequence of steps that must not repeat: effect/workflow definitions, activities,
  durable sleeps and signals, the Cloudflare Workflows engine of Alchemy, and starting a run from
  server code.
metadata:
  purpose: >
    Let an AI write a durable process with the official Effect workflow module and run it on
    Cloudflare, with the same code in tests and in production.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
---

# write-workflows

A workflow is a series of steps whose results are stored, so a run that is interrupted resumes after its last finished step. The definition is `effect/workflow`. Alchemy runs it on Cloudflare Workflows with `Cloudflare.Workflows.NativeEngine`, and the same code runs in memory in tests. plover adds no workflow type. The workflow lives in a second Worker of the same stack.

## Define it

The key makes a retried start return the run already started.

```ts no-check
import { Schema } from "effect";
import { Workflow } from "effect/workflow";

export const Checkout = Workflow.make("Checkout", {
  payload: { orderId: Schema.String },
  success: Schema.String,
  idempotencyKey: ({ orderId }) => orderId,
});
```

## Implement the steps

Each step is an `Activity`. Its result is stored the first time it completes, and a replay returns the stored result instead of running it again. Keep every side effect, such as a charge, an email or a write, inside an activity.

```ts no-check
import * as Workflows from "alchemy/Workflows";
import { Activity } from "effect/workflow";

export const CheckoutLive = Workflows.layer(
  Checkout,
  Effect.fn(function* ({ orderId }) {
    return yield* Activity.make({
      name: "charge",
      success: Schema.String,
      execute: chargeCard(orderId),
    });
  }),
);
```

A step that returns a value or fails with a typed error declares `success` and `error` schemas, because the result is stored as JSON.

## Wait without cost

`DurableClock.sleep({ name, duration })` waits on a Workflow sleep and costs nothing while it lasts. A `DurableDeferred` suspends the run until a person or a webhook sends a signal with `run.signal`. `withCompensation` attaches the undo of a step, and compensations run last step first.

## Run it

```ts no-check
Effect.provide(CheckoutLive.pipe(Layer.provideMerge(Cloudflare.Workflows.NativeEngine)));
```

`Workflows.RunWorkflow(Checkout)` resolved in the Worker's construction phase gives a client. `start({ orderId })` returns at once with a handle, and `get(executionId).status` reads the run. The website starts a run through the second Worker, which it binds as a service.

## Rules

- Give every activity and sleep a stable name, because the name is the replay key.
- A result stored by an activity must be serializable and within Cloudflare's size limit. Keep large data in storage and store a reference.
- Cloudflare's limits apply: steps per instance, the size of each result and a year at most for a wait.

## Common mistakes

### HIGH: A side effect outside an activity

The body reruns on replay, so a charge outside an activity happens twice.

### HIGH: Renaming an activity or a sleep

The name is the replay key, so a rename makes a run in flight treat the step as new. Add a new step and let old runs finish.
