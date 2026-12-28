---
name: trace-workers-requests
description: Use when a Cloudflare Worker written with Effect must show its own work in Cloudflare Workers traces and logs, with @r_masseater/workers-otel. Covers running Effect programs so Effect.withSpan and Effect.log land in the request's trace, naming each request after its route, turning on traces and logs for every Worker of an Alchemy stack, sampling, and calling Workers AI through the AI Gateway with a traced, retried call. Also use when Workers traces show only the platform's fetch, KV or D1 spans and none of the app's own. Not for checking spans in tests or after a deploy.
---

# trace-workers-requests

Cloudflare already records a span for each request and each binding call (KV, D1, R2, fetch). This skill adds the app's own spans and logs to that same trace. Three pieces do it, and a request is traced only when all that apply are in place:

1. The Alchemy stack turns traces and logs on for every Worker.
2. An Effect Worker of Alchemy provides `Cloudflare.Telemetry()`, and every Effect program that a framework or a plain `fetch` handler runs goes through `run` (or a runner) from `@r_masseater/workers-otel/workers-tracing/effect`.
3. The program that answers a request is wrapped in a span named after its route.

Install the package with `effect`, plus the optional peers of the parts you use (`alchemy` and `@alchemy.run/cloudflare`).

## Setup

### Turn on traces and logs in the stack

Wrap the stack's providers with `withWorkersTracing`. It changes every `Worker` the stack deploys:

```ts
import * as Cloudflare from "@alchemy.run/cloudflare";
import { withWorkersTracing } from "@r_masseater/workers-otel/workers-tracing/alchemy";
import * as Alchemy from "alchemy";
import { Effect } from "effect";

export default Alchemy.Stack(
  "notes",
  { providers: withWorkersTracing()(Cloudflare.providers()), state: Cloudflare.state() },
  Effect.gen(function* notes() {
    const website = yield* Cloudflare.Worker("Website", { main: "./src/worker.ts" });
    return { url: website.url };
  }),
);
```

For each Worker this sets `observability.enabled`, persisted logs without invocation logs, persisted traces, and `issues`, and raises `compatibility.date` to at least `COMPATIBILITY_DATE` (exported from the same entry). Settings that the Worker writes itself under `observability.logs` or `observability.traces` win over these defaults. A Worker with `observability: { traces: { enabled: false } }` keeps traces off and only gets `issues`, and a version that has a `parent` is left alone.

Options of `withWorkersTracing(options)`:

| Option            | Effect                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `traceSampleRate` | `headSamplingRate` of traces (default: Cloudflare's, every request).                                                        |
| `logSampleRate`   | `headSamplingRate` of logs.                                                                                                 |
| `tracePersist`    | `false` keeps traces only for export to `destinations`; default `true`.                                                     |
| `destinations`    | Names of OTLP export destinations added to the Worker's own.                                                                |
| `demotedRate`     | `(scriptName) => Effect<Option<number>>`; lowers both rates of an already deployed Worker to that value unless it is lower. |

### Provide `Cloudflare.Telemetry()` in an Effect Worker

A Worker whose handlers are Effects (the third argument of `Cloudflare.Worker`, or `.make()`) needs no runner: Alchemy runs each fetch, RPC call, cron run and Durable Object call, and `Cloudflare.Telemetry()` gives every one of them the Cloudflare tracer. Write the Worker in a `*.worker.ts` file, where msch lets it be the default export and provide its layers, and add `Cloudflare.Telemetry()` to the Worker's single `Effect.provide`:

```ts
import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";
import { HttpServerResponse } from "effect/http";

export default class Website extends Cloudflare.Worker<Website>()(
  "Website",
  { main: import.meta.url },
  Effect.gen(function* website() {
    return {
      fetch: Effect.logInfo("greeting").pipe(
        Effect.as(HttpServerResponse.text("hello")),
        Effect.withSpan("greeting.make"),
      ),
    };
  }).pipe(Effect.provide(Cloudflare.Telemetry())),
) {}
```

Keep `withWorkersTracing` on the stack's providers as well: it still sets sampling, persistence, Issues and the compatibility date of every Worker, and `Cloudflare.Telemetry()` refuses a compatibility date older than `MIN_CLOUDFLARE_TRACING_DATE`.

### Run every other Effect program through `run`

```ts
import { run } from "@r_masseater/workers-otel/workers-tracing/effect";
import { Effect } from "effect";

const greet = (name: string) =>
  Effect.logInfo(`greeting ${name}`).pipe(
    Effect.as(new Response(`hello ${name}`)),
    Effect.withSpan("greeting.make", { attributes: { "greeting.name": name } }),
  );

export default {
  fetch: (request: Request): Promise<Response> =>
    run(greet(new URL(request.url).searchParams.get("name") ?? "world")),
};
```

Each `run` provides the Cloudflare tracer of Alchemy (`CloudflareTracer` of `@alchemy.run/cloudflare`), built afresh for that run, and a structured console logger. Every sampled Effect span becomes a Workers span nested under the request's `fetch` span, binding spans such as `kv_put` nest under the Effect span that called them, and log lines belong to the current span. A failed Effect marks its span as an error with `effect.exit: "failure"`, logs `request failed` at Error with the cause, and rejects the promise.

The trace and span ids that Effect reports (`Effect.currentSpan`) are Effect's own, not those of the Workers spans. Wide events and `runWorkersAi` read the Workers trace id instead, so they match `$metadata.traceId` in Workers Observability.

A thrown `Response` below 500, or a thrown value with `isNotFound: true` such as the `notFound()` of TanStack Router, is an answer, not a failure: the span stays unset, and nothing is logged.

`run` resolves to the traced implementation only under the `workerd` export condition, which Cloudflare's tooling (Alchemy, Wrangler, the Cloudflare Vite plugin) uses. Under `node` and `browser` the same import is a plain runner with no tracing, so unit tests in Node need neither `cloudflare:workers` nor any stub.

## Core Patterns

### Give the program services with a runner

When the program needs services, build one runner at module scope and reuse it. `runner(layer)` builds a `ManagedRuntime`, so a call per request rebuilds the layer per request.

```ts
import { runner } from "@r_masseater/workers-otel/workers-tracing/effect";
import { Context, Effect, Layer } from "effect";

class Clock extends Context.Service<Clock, { readonly now: Effect.Effect<number> }>()(
  "notes/Clock",
) {}

const run = runner(Layer.succeed(Clock, { now: Effect.sync(() => Date.now()) }));

export default {
  fetch: (): Promise<Response> =>
    run(
      Clock.pipe(
        Effect.flatMap((clock) => clock.now),
        Effect.map((now) => new Response(`${now}`)),
        Effect.withSpan("clock.read"),
      ),
    ),
};
```

### Name each request after its route

Cloudflare's own span is always called `fetch`. Wrap the program that answers the request in a span named after the route, not after the path, so that requests of one route group together:

```ts
import { run } from "@r_masseater/workers-otel/workers-tracing/effect";
import { Effect } from "effect";

const loadNote = (id: string) =>
  Effect.succeed({ id }).pipe(Effect.withSpan("notes.load", { attributes: { "note.id": id } }));

const answerNote = (request: Request) =>
  loadNote(new URL(request.url).pathname.slice("/notes/".length)).pipe(
    Effect.map((note) => Response.json(note)),
    Effect.withSpan("GET /notes/:id", { attributes: { "http.route": "/notes/:id" } }),
  );

export default {
  fetch: (request: Request): Promise<Response> => run(answerNote(request)),
};
```

## Common Mistakes

### HIGH: running the program with `Effect.runPromise`

```ts
fetch: (request: Request): Promise<Response> => Effect.runPromise(answerNote(request)),
```

Effect's default tracer keeps spans in memory, so neither the route span nor `notes.load` nor the logs of the program reach Workers traces. Use `run` or a runner from `@r_masseater/workers-otel/workers-tracing/effect` for every program a request runs, including those inside server functions and loaders. The same holds for a `ManagedRuntime` of your own: run it through `runner(layer)` instead. A Worker that is nothing but `fetch`, `scheduled`, RPC methods or Durable Objects is simpler as an Effect Worker with `Cloudflare.Telemetry()`, where nothing is run by hand.

### HIGH: an Effect Worker without `Cloudflare.Telemetry()`

Alchemy runs the handlers with Effect's default tracer, so the Worker records only the platform's spans. Provide `Cloudflare.Telemetry()` in the Worker's `Effect.provide`, next to its binding layers.

Source: `Telemetry` in `@alchemy.run/cloudflare`.

### HIGH: running the program without a route span

The Effect spans hang directly under the platform's `fetch` span, so requests cannot be grouped by route. Wrap the program of each request in `Effect.withSpan("GET /notes/:id", …)`.

### HIGH: deploying without `withWorkersTracing`

Without it the Workers keep whatever observability they declare themselves, usually none, so there is no trace to add spans to, and the compatibility date is not raised. Wrap the providers of every stack that deploys a traced Worker. If one Worker sets `observability.traces.enabled: false`, that Worker stays untraced on purpose.

### MEDIUM: bundling a Worker without the `workerd` condition

A custom build (for example a test that bundles a Worker for Miniflare) that resolves only `node` or `browser` gets the plain runner, and the Worker silently records no Effect spans. Put `workerd` first in `resolve.conditions`.

Source: the `exports` of [package.json](../../package.json).

### MEDIUM: catching a redirect and failing with an Error

Turning a redirect or a not-found answer into `Effect.fail(new Error(...))` makes an ordinary answer an error span and a `request failed` log. Let the `Response` itself propagate; `run` already treats it as an answer.

## Completion

The task is done when a deployed request shows, in one trace, the route span (`GET /notes/:id`), the app's Effect spans nested under it, the binding spans nested under the Effect span that called them, and the app's logs attached to those spans. Check it before deploying with Miniflare and the OTLP receiver of `vitest-otlp`, described in <skill:@r_masseater/workers-otel#assert-telemetry-in-tests>. After a deploy, the `workers-traces` command of the separate `@r_masseater/workers-tracing` package reads the spans back from Cloudflare.

If the Effect spans are missing, look for a program run outside `run`. If the route span is missing, look for a handler that runs the program without a span named after the route. If nothing of the app shows, look at the stack's providers and the Worker's own `observability`.

## References

- When a Worker calls Workers AI, read [Workers AI calls](references/workers-ai.md) before writing the call.
- When the trace of every request is too much to keep and only failed, slow or marked requests matter, read [wide events](references/wide-events.md).
