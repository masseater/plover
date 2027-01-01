---
name: trace-vitest-runs
description: Use when spans of a Vitest run (the run, each test file and each test with its duration) must reach an OpenTelemetry backend whenever an OTLP endpoint is configured, for example to see slow tests of CI runs in Honeycomb, Grafana or Jaeger, with the lapse Vite plugin of @r_masseater/workers-otel. Covers adding lapse() to vite.config.ts, letting a cached Vite Task test task see the OTEL_* variables with withOtelEnv, and the variables that turn it on. Not for asserting on the telemetry of the code under test.
---

# trace-vitest-runs

`lapse()` adds a Vitest reporter that sends one trace for each run over OTLP/HTTP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set: `vitest.test_run`, below it a `vitest.module` for each test file, and below that a `vitest.test` for each test that ran. The service name is `vitest`. Without the variable the reporter does nothing, so local runs stay as they are.

A `vitest.module` span carries how long the file took to set its environment up, load and run its tests as `vitest.module.*_ms` attributes, and failed tests and files end with an error status. When `TRACEPARENT` is set, the run joins that trace.

## Setup

```sh
vp add -D @r_masseater/workers-otel effect
```

Add the plugin, and wrap the whole config with `withOtelEnv` after the `test` task is declared:

```ts
import { lapse, withOtelEnv } from "@r_masseater/workers-otel/lapse";
import { defineConfig } from "vite-plus";

export default withOtelEnv(
  defineConfig({
    plugins: [lapse()],
    run: { tasks: { test: { command: "vp test run", cache: { input: ["src/**"] } } } },
  }),
);
```

`withOtelEnv` adds `"OTEL_*"` to `untrackedEnv` of `run.tasks.test.cache` and keeps the rest of the task. Vite Task passes only a fixed list of variables to a cached task, so without it `vp run test` never sees `OTEL_EXPORTER_OTLP_ENDPOINT`, and the variables still do not change the cache key.

## Core Patterns

### Turn it on in CI

Set the standard exporter variables in the job that runs the tests:

```yaml
env:
  OTEL_EXPORTER_OTLP_ENDPOINT: https://otlp.example.com
  OTEL_EXPORTER_OTLP_HEADERS: authorization=Bearer ${{ secrets.OTLP_TOKEN }}
```

The exporter is the one of Effect, which also reads `OTEL_RESOURCE_ATTRIBUTES` (for the branch or the commit), `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` and `OTEL_EXPORTER_OTLP_COMPRESSION`.

### Cover every workspace

In a monorepo, apply both in every `vite.config.ts` that declares a `test` task; each one is a separate cached task with its own environment.

## Common Mistakes

### HIGH: `lapse()` without `withOtelEnv`

`vp test run` sends spans, but `vp run test` (and every hook or CI step that runs the cached task) starts Vitest without `OTEL_EXPORTER_OTLP_ENDPOINT`, so nothing is sent and nothing fails. Wrap the config with `withOtelEnv`.

### MEDIUM: wrapping a config that has no `test` task

`withOtelEnv` returns a config without `run.tasks.test`, and a `test` task with `cache: false`, unchanged. Declare the `test` task with its command inside the wrapped config. An uncached task sees every variable already.

### MEDIUM: setting the endpoint from a test

The reporter reads `OTEL_EXPORTER_OTLP_ENDPOINT` in the main process when the run starts. A variable set from inside a test file or a setup file comes too late. Set it in the environment of the command.

## Completion

Run the tests with `OTEL_EXPORTER_OTLP_ENDPOINT` pointing at the backend (or at a local collector) through the same command CI uses, such as `vp run test`, and find spans of service `vitest` there. Then run it without the variable and confirm the run behaves as before.
