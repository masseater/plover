---
name: trace-plover-app
description: >
  Use when the automatic measurement of a plover app must be stated, the Worker trace that belongs
  to a browser click must be found, traces and logs must be kept by deploying with
  tracedStackProps, or a change to plover or to an app must be checked for a lost span. Adding an
  app's own spans belongs to @r_masseater/workers-otel/workers-tracing.
---

# trace-plover-app

This skill exists to make the automatic measurement of a plover app something an AI can state, find in production, and protect against regressions.

Measurement is the first requirement of plover. The framework starts the tracing of the Worker and of the browser by itself. An app writes no tracer, no exporter and no instrumentation.

## What is recorded

On the Worker:

- A span for each request, with `http.route` and the response status.
- A span for each query and command call, named by its key, under the request span of `<base>_api/<key>`.
- A span for each query and command run, as a child of the page request or of the call.
- A `plover.audit` log for each command and a `plover.notice.held` log for each notice that `Notifier` holds back.
- Every Effect `Metric` the app updates in server code, such as `Metric.counter("todo.added")` in a command. plover exports them after each response as delta values, so the app adds no exporter and no wrapper around `Metric`.

In the browser:

- Page load, navigation and navigation timing.
- Clicks, with the CSS selector of the element, as `browser.user_action.click`.
- Every `fetch`, except the calls that send telemetry.
- The Web Vitals `ttfb`, `fcp`, `lcp`, `inp` and `cls`, long animation frames and unhandled errors.
- The Effect UI span of each query and command run. The HTTP call that a command makes is a child of that span, in the same trace.
- plover's own metrics: `plover.command` by `plover.outcome`, `plover.command.duration`, `plover.command.rollback` for optimistic commands that failed, `plover.request.retry`, `plover.list.wait` for infinite lists, and `plover.navigation` by whether link intent prefetched the page (`plover.prefetch`). A `Metric` the app updates in a component goes the same way.
- Each change of visibility as `browser.page.visibility`, a page restored from the back/forward cache as `browser.page.restored`, and leaving the page as `browser.page.hide` with how long it was visible (`browser.page.visible_duration`) and whether it went into the cache (`browser.page.persisted`).
- Content Security Policy violations, deprecation, intervention and crash reports from the Reporting API, and network errors through NEL. The `Reporting-Endpoints`, `Report-To` and `NEL` headers of `@r_masseater/workers-otel/security-headers` send them to `<base>_reports`, and the Worker logs each one as `browser.report` with its `type`, `url` and `body`.

Every span and log of the browser carries the app's `service.name`, which is the `name` in the app's `package.json`, and the device and network it ran on: `browser.connection.*` (effective type, RTT, downlink, save-data), `browser.device_memory`, `browser.hardware_concurrency`, `browser.screen.*` and `browser.viewport.*`. A browser that does not expose a value leaves its attribute out.

D1 queries need nothing from plover: the automatic tracing of Cloudflare records each one as a `d1_*` span with `cloudflare.d1.response.rows_read` and `rows_written`.

At build time, plover traces its own build as `plover.build` (service `plover-build`) with the file count and bytes of the client and Worker output, a `plover.prerender` span for each prerendered page with `url.path` and `plover.prerender.html_bytes`, and a `plover.build.file` span with the bytes of each JS, CSS, HTML and Wasm file. The spans go to `OTEL_EXPORTER_OTLP_ENDPOINT` when `OTEL_TRACES_EXPORTER` is `otlp`, as in CI, and nowhere otherwise.

## Where it goes

The browser posts its spans, logs and metrics to `<base>_otlp/v1/traces`, `<base>_otlp/v1/logs` and `<base>_otlp/v1/metrics` on the app's own Worker, in requests of at most 30 KiB and 256 items, so that the Worker accepts every one and a request still fits the 64 KiB keepalive budget while Chromium holds the budget of the request before it for a moment after its response is read. The Worker passes them to Workers Logs, each metric data point as one `otlp.metric` line with `metricName`, `kind` and the point's values; the Worker's own metrics take the same path inside the Worker. The paths are not traced themselves, so telemetry does not create telemetry.

Under `vp dev`, the same telemetry goes to a SQLite database instead: the dev server keeps every trace, log, metric and report the browser and the Worker send as one row of the `telemetry` table in `.plover/telemetry.db` at the app root, with `signal` (`traces`, `logs`, `metrics` or `reports`) and `body`, the request as OTLP JSON, and `.plover` ignores itself in git. Query it with SQLite's JSON functions, or pipe `sqlite3 .plover/telemetry.db "SELECT body FROM telemetry WHERE signal = 'traces'"` into `jq`, to see what a change did locally. The automatic spans of Cloudflare, such as `d1_*`, exist only after a deploy.

The Worker's request span records the browser's `traceparent` header as `http.request.header.traceparent`. To find the Worker's work for a click, search the logs for the trace ID of the browser span. The Worker trace that holds that ID is the one you want.

## Keep it

Traces and logs are kept only if the app's Alchemy stack takes `tracedStackProps()`, which also gives it the providers that `website()` needs. Without it the Worker still runs, but nothing is stored.

```ts no-check
import { tracedStackProps } from "@r_masseater/cloudflare-site/traced-providers";
import { Stack } from "alchemy";

export default Stack("my-app", tracedStackProps(), app);
```

The other logs of a request go into its one `wide_event`, which the Worker writes for every request that failed, answered 400 or more, or took a second or longer, and for 1% of the rest. So an `Effect.logInfo` in server code is missing for most requests, while every `plover.audit`, `plover.notice.held` and `browser.report` is written on its own.

After a deploy, check that spans really arrive. The command `workers-traces` of `@r_masseater/workers-tracing` does this; see <skill:@r_masseater/workers-tracing#check-spans-after-deploy>. Traces are kept only on the Workers Paid plan.

## Read errors in the original source

Read the errors of a plover app with `worker-logs`, not with Workers Issues: dispatch the `task` workflow of [masseater/plover](https://github.com/masseater/plover) with the task `worker-logs` and the settings `SERVICE=<name of the Worker> MINUTES=<length of the period>` (or `FROM_MS` and `TO_MS`), or run `vp run --filter cloudflare-logs worker-logs` in a checkout of that repository with the same settings and a Cloudflare token in the environment. Its `issues` section groups every failure of the browser and of the Worker and points each group at the `.ts` line that threw, with the source around it. It reads the Worker's maps through the Versions API and the browser's maps from the R2 bucket that `website()` fills, because the client serves no `.map` file.

In server code, write a caught error to an Effect log with its cause, such as `Effect.logError("todo.sync.failed", cause)`, and never `console`, which fails the build in any app file: the log carries `exception.type`, `exception.message` and `exception.stacktrace`, and the request's wide event keeps them in `logs[]`.

- A group is one type and one place in the app's code. The four failure types of plover, `PloverServerDefect`, `PloverServerDenied`, `PloverServerRejected` and `PloverTransportFailure`, group by type and the first line of the message, such as `HTTP 400 AddTodo`, so that the 400 of two endpoints stay apart.
- Read the counts beside the `denominator` section: the period really counted, the events read, the Worker's head sampling rate, and the `exception` events of Cloudflare by origin. A 5xx that Cloudflare answers, such as an exceeded CPU time, appears twice, as the Worker's exception and as the browser's `PloverServerRejected`.
- `probes` holds what plover's probe made. It never counts in `issues`. With the secret `PLOVER_PROBE_SECRET`, which the credential broker generates and hands to the deploy and to the `task` workflow, in the `x-plover-probe` header, `<base>_plover/probe` answers a page that throws a TypeError and calls a command that dies on the Worker; without it, the path answers 404. Dispatching the same `task` workflow with the task `probe-production` opens it in the deployed apps in Chrome and in the WebKit of an iPhone.

In the browser:

- `PloverServerDefect` is not sent, because the Worker keeps the same failure in its wide event. `PloverServerDenied` and `PloverTransportFailure` are sent as Warn, and `PloverServerRejected` and every other error as Error.
- The same error is sent once a page. Leaving the page sends a Warn log with the number not sent in `plover.suppressed_count`, which the count of its group includes.
- `plover({ sampling: { browser } })` keeps that share of the spans and logs, chosen by trace ID so that a trace stays whole, and once a page for logs without one. Warn and above and error spans are always sent. The default is 1.
- Effect logs reach the console only in a dev build.

Each day the governor lowers the sampling rate of the Workers whose logs pass a daily limit, one for the Workers that `website()` tags `plover-website` and one for the others. It records the rate in the `governor-demotions` KV namespace, the deploy keeps it, and the record goes once the Worker's full volume would fit again.

Workers Logs keeps every event for 7 days, and `issues` reads only that. The R2 archive keeps 1% of the successful requests and is not resolved to the source. A stack longer than 16,384 characters can be cut.

## Follow one click to the database

Read one request from the click in the browser to D1 with `trace-timeline`: dispatch the `task` workflow with the task `trace-timeline` and `TRACE_ID=<trace ID of the browser>` or `RAY_ID=<Ray ID>`, with `MINUTES` for the period, or run `vp run --filter cloudflare-logs trace-timeline` with the same settings. It prints one line for each span or log, ordered by start, with its layer: `browser`, `worker` (the wide event and the spans of the Worker, D1 included) or `edge` (the spans of Cloudflare before the Worker, from Cloudflare Traces of the zone).

- The browser records the Ray ID of each response in `cloudflare.ray_id`: on fetch spans from the `cf-ray` header, and on `browser.navigation_timing` and `browser.resource_timing` logs from `Server-Timing: cfRay`, which the zone adds to every response, so a prerendered page that no Worker serves still has one.
- Cloudflare Traces of masseater.dev record 1% of the requests. A request with the `x-trace-verify` header is always recorded, so send it to follow one request on purpose.

## Check that nothing was lost

The end-to-end test of the sample app is the guard. It builds the sample app, runs it in Miniflare, clicks in Chrome, and asserts each of these.

- The Worker records the page request, its root `fetch` span and the query span in one trace.
- A command's request and its handler are in one trace, the request has `http.route` `/_api/<key>`, and the handler span is named after the key.
- The browser records `documentLoad`, the command span, the HTTP client span (`POST` with `url.path` `/_api/<key>`) in the command's trace, the click and all five Web Vitals.
- The browser's spans and logs carry the device attributes, and closing the page records `browser.page.hide` with the visible time.
- The build records `plover.build`, a `plover.prerender` span and a `plover.build.file` span with their sizes.
- The Worker's `traceparent` header holds the browser command's trace ID.
- A command's `plover.audit` and `plover.notice.held`, and the `browser.report` of both the list that Chrome sends and the single report that Safari sends, arrive from requests without the `x-trace-verify` header.
- A metric the app updates in a command (`todo.added`) and plover's `plover.command` with `plover.outcome` `succeeded` both arrive as `otlp.metric` lines.

A second test, `failures.test.ts` of the sample app, builds the app with and without a base, makes every kind of failure in Chrome, Firefox and WebKit, and asserts that the logs the Worker receives group into one issue per kind at the line that threw.

A change that makes any of these fail is a regression in plover, even when every other test passes. Fix the cause. Do not remove the assertion.

When a change adds a new kind of signal, add its assertion to the same test.

## Common mistakes

### HIGH: Adding a tracer or the OpenTelemetry SDK to the app

plover already records and sends the telemetry of the page and the Worker. A second tracer duplicates every span and splits the trace.

### HIGH: Deploying without `tracedStackProps()`

Spans are produced but not kept. The first sign is an empty trace view for a Worker that serves requests.

### MEDIUM: Searching for the Worker trace by time

Use the trace ID of the browser span. Requests from many clicks overlap in time.

### MEDIUM: Treating a missing browser span as a browser bug

Check the `_otlp` paths first. The Worker must serve `POST <base>_otlp/v1/traces` and `<base>_otlp/v1/logs`, and the Worker accepts only same-origin `POST` requests on them.

This skill describes [the telemetry of the Worker](../../../plover-worker/src/record-telemetry), [the telemetry of a page](../../../plover-render/src/browser-telemetry), [the grouping of issues](../../../../tools/cloudflare-logs/src/issues) and the tests [`todos.test.ts`](../../../../apps/plover-todo/src/todo/todos.test.ts) and [`failures.test.ts`](../../../../apps/plover-todo/src/failures.test.ts) of the sample app.
