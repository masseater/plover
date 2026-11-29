---
name: schedule-cron-tasks
description: >
  Not implemented yet. Use when a plover app must run a task on a schedule, such as a nightly
  cleanup: one Cron export in a *.server.ts file with a schedule written in JST.
metadata:
  purpose: >
    Let an AI add a periodic task with one export.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# schedule-cron-tasks

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

```ts no-check
export const NightlyCleanup = Cron.make(
  "cleanup/Nightly",
  "0 3 * * *",
  Effect.gen(function* () {
    yield* Effect.log("cleaning up");
  }),
);
```

The schedule is written in JST. plover converts it to the UTC Cron Trigger, registers it on deploy, and dispatches the `scheduled` event by its expression. Each run is a span.

To run work that is slow or must retry, the cron enqueues a job instead of doing it inline.

## The promise

An AI that has this skill can add a periodic task with one export.
