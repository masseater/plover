---
name: schedule-cron-tasks
description: >
  Use when a plover app must run a task on a schedule, such as a nightly cleanup or a periodic
  sync: a cron trigger declared with Cloudflare.Workers.cron in a second Alchemy Worker of the
  same stack, expressed in UTC, with the run reported through logs.
---

# schedule-cron-tasks

This skill exists to let an AI add a scheduled task with the official Alchemy cron API, and keep its schedule and its handler in one place.

One call declares both halves of a scheduled Worker: `Cloudflare.Workers.cron(expression, handler)` attaches the expression at deploy time and registers the `scheduled` listener that runs the handler. plover adds no cron type. The task lives in a second Worker of the same stack.

```ts no-check
export default class Nightly extends Cloudflare.Worker<Nightly>()(
  "Nightly",
  { main: import.meta.url },
  Effect.gen(function* construct() {
    yield* Cloudflare.Workers.cron("0 18 * * *", (controller) =>
      purgeExpired.pipe(
        Effect.withSpan("nightly/purge-expired", {
          attributes: { scheduledTime: controller.scheduledTime },
        }),
      ),
    );
    return {};
  }).pipe(Effect.provide(Cloudflare.Workers.CronEventSourceLive)),
) {}
```

Register `cron` once for each schedule. Each handler runs only for fires of its own expression.

## 前提

- <skill:@r_masseater/plover-skills#declare-plover-stack>

## Write the expression in UTC

Cloudflare reads every expression in UTC. `0 18 * * *` is 03:00 the next day in Japan. Convert from Japan time when writing it, and keep the Japan time in the span name or the log so a reader can check it.

## Rules

- A failing handler does not crash the Worker. The event source catches it, so log or report the failure inside the handler.
- Make the task safe to run twice. A fire can be delivered again. Where a second write to D1 would do harm, write through `atomicallyOnce(drizzle)(mark, writes)` of `@r_masseater/plover/d1` with `controller.scheduledTime` in the mark.
- The finest granularity is one minute.
- For a long or crash-safe job, start a workflow from the cron instead of doing the work in the handler.

## Test it

Test the handler as an Effect with its dependencies provided, and read the stack output `worker.crons` for the expressions that are deployed.

## Common mistakes

### HIGH: Writing the expression in Japan time

`0 3 * * *` runs at noon in Japan. Convert to UTC.

### MEDIUM: Doing a long job inside the handler

A handler has the Worker's limits. Hand the job to a queue or a workflow.

This skill describes [`apps/task-cache/alchemy.run.ts`](https://github.com/masseater/masseater.dev/blob/74a5ed875108405b010fa2ba365c75d3d11cba91/apps/task-cache/alchemy.run.ts).
