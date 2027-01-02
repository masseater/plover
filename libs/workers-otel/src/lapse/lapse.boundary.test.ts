import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { Cause } from "effect";
import { Array as Arr, Effect, ManagedRuntime, pipe } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect, test } from "vite-plus/test";

import { waitForSpans } from "#/vitest-otlp.ts";

/** @hime5 workers-otel.test.lapse-boundary.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 workers-otel.test.lapse-boundary.traced-file */
const TRACED_FILE = "src/analytics-engine/index-bytes.test.ts";

/** @hime5 workers-otel.test.lapse-boundary.succeeded */
const SUCCEEDED = 0;

/** @hime5 workers-otel.test.lapse-boundary.trace-id */
const TRACE_ID = "0af7651916cd43dd8448eb211c80319c";

/** @hime5 workers-otel.test.lapse-boundary.caller-span */
const CALLER_SPAN = "b7ad6b7169203331";

/** @hime5 workers-otel.test.lapse-boundary.vitest-run */
const vitestRun = ChildProcessSpawner.ChildProcessSpawner.pipe(
  Effect.flatMap((spawner) =>
    spawner.exitCode(
      ChildProcess.make("vp", ["test", "run", TRACED_FILE], {
        cwd: new URL("../../", import.meta.url).pathname,
        env: { TRACEPARENT: `00-${TRACE_ID}-${CALLER_SPAN}-01` },
        extendEnv: true,
      }),
    ),
  ),
);

/** @hime5 workers-otel.test.lapse-boundary.spans-of-one-file */
const LEAST_SPANS = 3;

/** @hime5 workers-otel.test.lapse-boundary.sent */
const sent = Effect.gen(function* sentSpans() {
  const exitCode = yield* vitestRun;
  const spans = yield* waitForSpans({
    where: (span) => span.resource["service.name"] === "vitest",
    count: LEAST_SPANS,
  });
  const named = (name: string): Effect.Effect<(typeof spans)[number], Cause.NoSuchElementError> =>
    pipe(
      spans,
      Arr.findFirst((span) => span.name === name),
      Effect.fromOption,
    );
  return {
    exitCode,
    run: yield* named("vitest.test_run"),
    file: yield* named("vitest.module"),
    first: yield* named("vitest.test"),
  };
});

test("a Vitest run sends one span for the run, for each test file and for each test", () =>
  Effect.gen(function* traced() {
    const { exitCode, run, file, first } = yield* sent;

    expect(exitCode).toBe(SUCCEEDED);
    expect(run).toMatchObject({ traceId: TRACE_ID, parentSpanId: CALLER_SPAN });
    expect(file).toMatchObject({
      traceId: TRACE_ID,
      parentSpanId: run.spanId,
      attributes: { "vitest.module.state": "passed" },
    });
    expect(first).toMatchObject({
      traceId: TRACE_ID,
      parentSpanId: file.spanId,
      attributes: { "vitest.test.state": "passed" },
    });
  }).pipe(services.runPromise));
