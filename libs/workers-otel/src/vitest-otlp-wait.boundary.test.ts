import { clearTelemetry, receivedSpans, waitForSpans } from "@r_masseater/workers-otel/vitest-otlp";
import { Duration, Effect, Layer, ManagedRuntime } from "effect";
import { FetchHttpClient } from "effect/http";
import { Otlp, OtlpSerialization } from "effect/observability";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

/** @hime5 workers-otel.test.vitest-otlp-wait.telemetry */
const telemetry = Otlp.layerFromConfig({ resource: { serviceName: "waiting" } }).pipe(
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer),
);

/** @hime5 workers-otel.test.vitest-otlp-wait.short-wait-millis */
const SHORT_WAIT_MILLIS = 50;

/** @hime5 workers-otel.test.vitest-otlp-wait.short-wait */
const SHORT_WAIT = Duration.millis(SHORT_WAIT_MILLIS);

test("waiting reports how much arrived when the expected telemetry never comes", () =>
  Effect.gen(function* never() {
    const error = yield* Effect.flip(
      waitForSpans({ where: (span) => span.name === "never", timeout: SHORT_WAIT }),
    );

    expect(error.message).toBe("Expected 1 spans within 50ms, received 0 matching of 0.");
  }).pipe(Effect.runPromise));

test("waiting keeps real time while the test clock stands still", () =>
  Effect.gen(function* standingClock() {
    const error = yield* Effect.flip(
      waitForSpans({ where: (span) => span.name === "never", timeout: SHORT_WAIT }),
    );

    expect(error.message).toBe("Expected 1 spans within 50ms, received 0 matching of 0.");
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

test("clearing drops what was received so far", () =>
  Effect.gen(function* clearing() {
    const runtime = ManagedRuntime.make(telemetry);
    const context = yield* runtime.contextEffect;
    yield* Effect.void.pipe(Effect.withSpan("before clear"), Effect.provideContext(context));
    yield* runtime.disposeEffect;
    yield* waitForSpans();

    yield* clearTelemetry;

    const remaining = yield* receivedSpans;

    expect(remaining).toStrictEqual([]);
  }).pipe(Effect.runPromise));
