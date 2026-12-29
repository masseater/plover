import { unsampled } from "@r_masseater/plover-model/unsampled";
import type { toAnalyticsDataPoint } from "@r_masseater/workers-otel/analytics-engine";
import type { formatWideEvent } from "@r_masseater/workers-otel/workers-tracing/effect";
import { Array as Arr, Effect, Logger, Option, References, pipe } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { afterEach, expect, test } from "vite-plus/test";

import { installWorkerEnv } from "#/worker-env/index.ts";

import { sampledFetch } from "./request-metrics.ts";

type AnalyticsEngineDataPoint = ReturnType<typeof toAnalyticsDataPoint>;
type WideEvent = ReturnType<typeof formatWideEvent>;

/** @hime5 plover.request-metrics.test.http-ok */
const HTTP_OK = 200;

/** @hime5 plover.request-metrics.test.http-internal-error */
const HTTP_INTERNAL_ERROR = 500;

/** @hime5 plover.request-metrics.test.unsampled-roll */
const UNSAMPLED_ROLL = 0.99;

/** @hime5 plover.request-metrics.test.one-event */
const ONE_EVENT = 1;

/** @hime5 plover.request-metrics.test.two-events */
const TWO_EVENTS = 2;

/** @hime5 plover.request-metrics.test.first-index */
const FIRST_INDEX = 0;

/** @hime5 plover.request-metrics.test.second-index */
const SECOND_INDEX = 1;

/** @hime5 plover.request-metrics.test.recorder */
interface Recorder {
  readonly points: AnalyticsEngineDataPoint[];
  readonly wideEvents: WideEvent[];
}

const makeRecorder = (): Readonly<{
  recorder: Recorder;
  runWith: (
    response: Effect.Effect<HttpServerResponse.HttpServerResponse>,
    request: Request,
  ) => Promise<HttpServerResponse.HttpServerResponse>;
}> => {
  const points: AnalyticsEngineDataPoint[] = [];
  const wideEvents: WideEvent[] = [];
  installWorkerEnv({
    REQUEST_METRICS: {
      writeDataPoint: (point: AnalyticsEngineDataPoint): void => {
        points.push(point);
      },
    },
  });
  return {
    recorder: { points, wideEvents },
    runWith: (response, request) =>
      sampledFetch(response, {
        sampleRoll: () => UNSAMPLED_ROLL,
        onFlush: (event) => {
          wideEvents.push(event);
        },
      }).pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          HttpServerRequest.fromWeb(request),
        ),
        Effect.scoped,
        Effect.runPromise,
      ),
  };
};

afterEach(() => {
  installWorkerEnv({});
});

test("records 100% population Analytics Engine stats while discarding unsampled fast wide_event logs", () =>
  Effect.gen(function* verifiesFastUnsampled() {
    const { recorder, runWith } = makeRecorder();
    const okResponse = Effect.logInfo("buffered").pipe(
      Effect.withSpan("page.render"),
      Effect.as(
        HttpServerResponse.text("ok", {
          status: HTTP_OK,
        }),
      ),
    );
    const response = yield* Effect.promise(() =>
      runWith(
        okResponse,
        Object.assign(new Request("https://masseater.dev/_speculation-rules"), {
          cf: { verifiedBotCategory: "Search Engine Crawler" },
        }),
      ),
    );
    const blobs = pipe(
      Arr.get(recorder.points, FIRST_INDEX),
      Option.flatMap((point) => Option.fromUndefinedOr(point.blobs)),
      Option.getOrElse((): readonly string[] => []),
    );
    const statusDouble = pipe(
      Arr.get(recorder.points, FIRST_INDEX),
      Option.flatMap((point) => Option.fromUndefinedOr(point.doubles)),
      Option.flatMap((doubles) => Arr.get(doubles, FIRST_INDEX)),
    );

    expect(response.status).toBe(HTTP_OK);
    expect(recorder.wideEvents).toStrictEqual([]);
    expect(recorder.points).toHaveLength(ONE_EVENT);
    expect(blobs).toStrictEqual([
      "plover-test",
      "/_speculation-rules",
      "none",
      "Search Engine Crawler",
    ]);
    expect(statusDouble).toStrictEqual(Option.some(HTTP_OK));
  }).pipe(Effect.runPromise));

const runForcedRequests = (
  runWith: ReturnType<typeof makeRecorder>["runWith"],
): Effect.Effect<void> =>
  Effect.gen(function* executeBoth() {
    const tracedOk = Effect.void.pipe(
      Effect.withSpan("speculation.build"),
      Effect.as(HttpServerResponse.text("{}", { status: HTTP_OK })),
    );
    const errorResponse = Effect.succeed(
      HttpServerResponse.text("boom", { status: HTTP_INTERNAL_ERROR }),
    );
    yield* Effect.promise(() =>
      runWith(
        tracedOk,
        new Request("https://masseater.dev/_speculation-rules", {
          headers: { "x-trace-verify": "verify-123" },
        }),
      ),
    );
    yield* Effect.promise(() => runWith(errorResponse, new Request("https://masseater.dev/fail")));
  });

test("force-flushes wide_event with child spans on x-trace-verify header or 500 error", () =>
  Effect.gen(function* verifiesForcedFlush() {
    const { recorder, runWith } = makeRecorder();
    yield* runForcedRequests(runWith);
    const firstEvent = Option.getOrThrow(Arr.get(recorder.wideEvents, FIRST_INDEX));
    const secondEvent = Option.getOrThrow(Arr.get(recorder.wideEvents, SECOND_INDEX));
    const childNames = pipe(
      firstEvent.spans,
      Arr.map((span) => span.name),
    );

    expect(recorder.points).toHaveLength(TWO_EVENTS);
    expect(recorder.wideEvents).toHaveLength(TWO_EVENTS);
    expect(firstEvent).toMatchObject({
      event: "wide_event",
      service: "plover-test",
      method: "GET",
      route: "/_speculation-rules",
      verifyMarker: "verify-123",
      hasError: false,
    });
    expect(childNames).toStrictEqual(["speculation.build"]);
    expect(secondEvent).toMatchObject({
      event: "wide_event",
      route: "/fail",
      statusCode: HTTP_INTERNAL_ERROR,
    });
  }).pipe(Effect.runPromise));

test("a log written as unsampled is kept when the other logs of its request are dropped", () =>
  Effect.gen(function* keepsUnsampled() {
    const kept: unknown[] = [];
    const recorded = Logger.make(({ message }) => {
      kept.push(message);
    });
    const request = new Request("https://masseater.dev/_reports", { method: "POST" });
    const always = unsampled(Effect.logInfo("kept"));
    const response = Effect.logInfo("dropped").pipe(
      Effect.andThen(always),
      Effect.as(HttpServerResponse.text("ok", { status: HTTP_OK })),
    );
    yield* sampledFetch(response, { sampleRoll: () => UNSAMPLED_ROLL }).pipe(
      Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        HttpServerRequest.fromWeb(request),
      ),
      Effect.provideService(References.CurrentLoggers, new Set([recorded])),
      Effect.scoped,
    );

    expect(kept).toStrictEqual([["kept"]]);
  }).pipe(Effect.runPromise));
