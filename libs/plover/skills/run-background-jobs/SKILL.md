---
name: run-background-jobs
description: >
  Not implemented yet. Use when slow or retryable work must leave a request in a plover app:
  declaring a job with a payload schema, implementing it in a *.server.ts file, enqueuing it with
  an optional delay, and relying on retries and a dead-letter queue.
metadata:
  purpose: >
    Let an AI move slow work out of a request by declaring a job and enqueuing it.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# run-background-jobs

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

A job has the same two-file shape as a query or a command.

## Declare it

```ts no-check
export class SendDigest extends Job.Service<SendDigest>()("digest/SendDigest", {
  payload: Schema.Struct({ userId: Schema.String }),
}) {}
```

## Implement it

```ts no-check
export const SendDigestLive = SendDigest.toLayer(
  Effect.gen(function* () {
    const db = yield* Database;
    return ({ userId }) => Effect.log(`digest for ${userId}`);
  }),
);
```

## Enqueue it

```ts no-check
yield * SendDigest.enqueue({ userId }, { delay: "10 minutes" });
```

The delay is optional.

## What plover does with no app code

- One queue per app carries every job. Each payload is encoded with the job's schema and dispatched by key.
- A failed run retries with exponential backoff up to 5 times, then goes to the dead-letter queue.
- The span of the run links to the span that enqueued it.

## The promise

An AI that has this skill can move slow work out of a request by declaring a job and enqueuing it.
