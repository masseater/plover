---
name: run-background-jobs
description: >
  Use when slow or retryable work must leave a request in a plover app: a Cloudflare Queue and its
  dead-letter queue in the stack, sending from server code through the queue binding, and a
  consumer Worker that handles batches with retries.
metadata:
  purpose: >
    Let an AI move work out of a request with the official Alchemy Queue API, and make the work
    safe to repeat.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
---

# run-background-jobs

A Cloudflare Queue delivers each message at least once, in batches, so the work must be safe to repeat. plover adds no job type. The website sends, and a second Worker of the same stack consumes.

## Declare the queues

A queue with a dead-letter queue is the default, because Cloudflare does not alert on a message that keeps failing.

```ts no-check
import * as Cloudflare from "@alchemy.run/cloudflare";

export const DeadLetters = Cloudflare.Queues.Queue("DeadLetters");
export const Jobs = Cloudflare.Queues.Queue("Jobs");
```

Put `Jobs` in the website's `env` so server code can send.

## Send from server code

```ts no-check
import { Effect } from "effect";

import { env } from "#/shared/env/index.server.ts";

export const enqueue = (job: DigestJob) =>
  Effect.tryPromise(() => env.JOBS.send(job)).pipe(Effect.orDie);
```

`sendBatch` sends up to a hundred messages in one call. Encode the body with a schema from a shared module, so the sender and the consumer agree.

## Consume in a second Worker

The consumer subscribes in its construction phase, and each batch arrives as a `Stream`.

```ts no-check
export default class Consumer extends Cloudflare.Worker<Consumer>()(
  "Consumer",
  { main: import.meta.url },
  Effect.gen(function* construct() {
    const jobs = yield* Jobs;
    const deadLetters = yield* DeadLetters;
    yield* Cloudflare.Queues.consumeQueueMessages<DigestJob>(
      jobs,
      { batchSize: 25, maxRetries: 3, retryDelay: "30 seconds", deadLetterQueue: deadLetters },
      (messages) => Stream.runForEach(messages, (message) => sendDigest(message.body)),
    );
    yield* Cloudflare.Queues.consumeQueueMessages<DigestJob>(deadLetters, (messages) =>
      Stream.runForEach(messages, (message) =>
        Effect.logError(`gave up on ${message.body.userId} after ${message.attempts} attempts`),
      ),
    );
    return {};
  }).pipe(Effect.provide(Cloudflare.Queues.EventSourceLive)),
) {}
```

When the handler succeeds the whole batch is acknowledged, and when it fails the whole batch is retried. Replace the dead-letter log with a stored message or an alert.

## Rules

- Make the work safe to repeat: check whether it is done, or write results under a key derived from the message.
- Keep one queue per kind of work only when the retry rules differ.
- A queue send is pay-as-you-go beyond the included operations. Estimate the volume first.

## Common mistakes

### HIGH: Work that is not safe to repeat

A retried batch runs a message again. A charge or an email needs a key that makes the second run a no-op.

### HIGH: No dead-letter consumer

A message that fails `maxRetries` times is dropped, or sits unseen in the dead-letter queue.
