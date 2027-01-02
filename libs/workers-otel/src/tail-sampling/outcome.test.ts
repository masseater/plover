import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import {
  Array as Arr,
  Cause,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

import type { TailSampleLogEntry, WideEvent } from "./decision.ts";
import { withTailSampling } from "./index.ts";

/** @hime5 workers-otel.test.outcome.no-amount */
const NO_AMOUNT = 0;

/** @hime5 workers-otel.test.outcome.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 workers-otel.test.outcome.count-start */
const COUNT_START = 1;

/** @hime5 workers-otel.test.outcome.pair-size */
const PAIR_SIZE = 2;

/** @hime5 workers-otel.test.outcome.origin */
const ORIGIN = 0;

/** @hime5 workers-otel.test.outcome.authority */
const AUTHORITY = "masseater/masseater.dev#2385 4 Worker 側の失敗を必ず残す";

/** @hime5 workers-otel.test.outcome.unprocessable */
const UNPROCESSABLE = 422;

/** @hime5 workers-otel.test.outcome.ok */
const OK = 200;

/** @hime5 workers-otel.test.outcome.server-error */
const SERVER_ERROR = 500;

/** @hime5 workers-otel.test.outcome.unavailable */
const UNAVAILABLE = 503;

/** @hime5 workers-otel.test.outcome.not-found */
const NOT_FOUND = 404;

/** @hime5 workers-otel.test.outcome.error-length */
const ERROR_LENGTH = 1000;

/** @hime5 workers-otel.test.outcome.errors-in-the-margin */
const ERRORS_IN_THE_MARGIN = 215;

/** @hime5 workers-otel.test.outcome.errors-past-the-margin */
const ERRORS_PAST_THE_MARGIN = 300;

/** @hime5 workers-otel.test.outcome.many-spans */
const MANY_SPANS = 3000;

/** @hime5 workers-otel.test.outcome.span-padding */
const SPAN_PADDING = 100;

const taggedError = Schema.TaggedError;

class Broken extends taggedError<Broken, { readonly brand: unique symbol }>()("Broken", {
  reason: Schema.String,
}) {}

/** @hime5 workers-otel.test.outcome.summary */
interface Summary {
  readonly flushed: boolean;
  readonly hasError: boolean;
  readonly statusCode: number | "none";
  readonly errorLogsWithException: number;
  readonly repeatedLogs: number;
  readonly droppedSpans: boolean;
  readonly droppedLogs: boolean;
  readonly failedSpans: number;
}

/** @hime5 workers-otel.test.outcome.request */
type Request = Effect.Effect<Readonly<{ status: number }>, Broken | Response>;

/** @hime5 workers-otel.test.outcome.case */
interface Case {
  readonly request: () => Request;
  readonly expected: Summary;
}

const answered = (status: number): Effect.Effect<Readonly<{ status: number }>> =>
  Effect.succeed({ status });

const broken = (reason: string): Broken => Broken.make({ reason });

const handledFn = Effect.fn(function* step() {
  return yield* broken("handled");
});

const loggedFn = Effect.fn(function* load() {
  return yield* broken("load");
});

/** @hime5 workers-otel.test.outcome.unflushed */
const UNFLUSHED: Summary = {
  flushed: false,
  hasError: false,
  statusCode: "none",
  errorLogsWithException: NO_AMOUNT,
  repeatedLogs: NO_AMOUNT,
  droppedSpans: false,
  droppedLogs: false,
  failedSpans: NO_AMOUNT,
};

/** @hime5 workers-otel.test.outcome.failing */
const FAILING: Summary = {
  flushed: true,
  hasError: true,
  statusCode: SERVER_ERROR,
  errorLogsWithException: SINGLE_UNIT,
  repeatedLogs: NO_AMOUNT,
  droppedSpans: false,
  droppedLogs: false,
  failedSpans: NO_AMOUNT,
};

/** @hime5 workers-otel.test.outcome.many-spans-effect */
const manySpans = Effect.forEach(
  Arr.range(COUNT_START, MANY_SPANS),
  (index) =>
    Effect.void.pipe(Effect.withSpan(`span-${String(index)}-${Str.repeat("x", SPAN_PADDING)}`)),
  { concurrency: 1, discard: true },
);

const errorsLogged = (count: number): Request =>
  Effect.forEach(
    Arr.range(COUNT_START, count),
    () => Effect.logError(Str.repeat("x", ERROR_LENGTH)),
    {
      concurrency: 1,
      discard: true,
    },
  ).pipe(Effect.andThen(answered(OK)));

const dieLogged = (): Request =>
  Effect.die(broken("logged")).pipe(
    Effect.tapCause((cause) => Effect.logError("plover server implementation died", cause)),
  );

const failureLoggedThenOrDie = (): Request =>
  loggedFn().pipe(
    Effect.tapCause((cause) => Effect.logError("app.load failed", cause)),
    Effect.orDie,
    Effect.catchCause((cause) =>
      Effect.logError("plover server implementation died", cause).pipe(
        Effect.andThen(answered(SERVER_ERROR)),
      ),
    ),
  );

const recoveredThenDie = (): Request => {
  const died = Effect.die(broken("second"));
  return Effect.fail(broken("first")).pipe(
    Effect.tapCause((cause) => Effect.logError("first failed", cause)),
    Effect.ignore,
    Effect.andThen(died),
  );
};

const manySpansThenDie = (): Request => {
  const died = Effect.die(broken("many"));
  return manySpans.pipe(Effect.andThen(died));
};

const warnedThenDie = (): Request => {
  const failed = broken("retried");
  return Effect.logWarning("retrying", Cause.fail(failed)).pipe(Effect.andThen(Effect.die(failed)));
};

/** @hime5 workers-otel.test.outcome.cases */
const CASES: Readonly<Record<string, Case>> = {
  "missing-answered-404-in-a-span": {
    request: () =>
      Effect.fail(new Response("", { status: NOT_FOUND })).pipe(Effect.withSpan("lookup")),
    expected: { ...UNFLUSHED, flushed: true, statusCode: NOT_FOUND },
  },
  "errors-in-the-margin": {
    request: () => errorsLogged(ERRORS_IN_THE_MARGIN),
    expected: { ...UNFLUSHED, flushed: true, hasError: true, statusCode: OK },
  },
  "errors-past-the-margin": {
    request: () => errorsLogged(ERRORS_PAST_THE_MARGIN),
    expected: {
      ...UNFLUSHED,
      flushed: true,
      hasError: true,
      statusCode: OK,
      droppedLogs: true,
    },
  },
  "declared-failure-answered-422": {
    request: () =>
      Effect.fail(broken("declared")).pipe(
        Effect.withSpan("service"),
        Effect.catchTag("Broken", () => answered(UNPROCESSABLE)),
      ),
    expected: { ...UNFLUSHED, flushed: true, statusCode: UNPROCESSABLE, failedSpans: SINGLE_UNIT },
  },
  "fn-failure-handled": {
    request: () => handledFn().pipe(Effect.catchTag("Broken", () => answered(OK))),
    expected: UNFLUSHED,
  },
  interrupted: { request: () => Effect.interrupt, expected: UNFLUSHED },
  die: { request: () => Effect.die(broken("die")), expected: FAILING },
  "failed-with-503": {
    request: () => Effect.fail(new Response("", { status: UNAVAILABLE })),
    expected: { ...FAILING, statusCode: UNAVAILABLE },
  },
  "logged-die-returned": { request: dieLogged, expected: FAILING },
  "fn-failure-logged-then-orDie": {
    request: failureLoggedThenOrDie,
    expected: { ...FAILING, repeatedLogs: SINGLE_UNIT, failedSpans: SINGLE_UNIT },
  },
  "recovered-then-unlogged-die": {
    request: recoveredThenDie,
    expected: { ...FAILING, errorLogsWithException: PAIR_SIZE },
  },
  "warned-then-die": { request: warnedThenDie, expected: FAILING },
  "many-spans-then-die": {
    request: manySpansThenDie,
    expected: { ...FAILING, droppedSpans: true },
  },
};

/** @hime5 workers-otel.test.outcome.scenarios */
const SCENARIOS: readonly string[] = Rec.keys(CASES);

const caseOf = (scenario: string): Case =>
  Option.getOrElse(Option.fromUndefinedOr(CASES[scenario]), () => ({
    request: () => answered(OK),
    expected: UNFLUSHED,
  }));

const hasAllExceptionFields = (entry: TailSampleLogEntry): boolean =>
  Predicate.isString(entry["exception.type"]) &&
  Predicate.isString(entry["exception.message"]) &&
  Str.isNonEmpty(entry["exception.stacktrace"] ?? "");

const countOf = (
  logs: readonly TailSampleLogEntry[],
  predicate: (entry: TailSampleLogEntry) => boolean,
): number => pipe(logs, Arr.filter(predicate), Arr.length);

const summaryOf = (event: WideEvent): Summary => ({
  flushed: true,
  hasError: event.hasError,
  statusCode: event.statusCode ?? "none",
  errorLogsWithException: countOf(
    event.logs,
    (entry) => entry.level === "Error" && hasAllExceptionFields(entry),
  ),
  repeatedLogs: countOf(event.logs, (entry) => entry["exception.repeated"] === true),
  droppedSpans: (event.droppedSpans ?? NO_AMOUNT) > ORIGIN,
  droppedLogs: (event.droppedLogs ?? NO_AMOUNT) > ORIGIN,
  failedSpans: pipe(
    event.spans,
    Arr.filter(({ status }) => status === "error"),
    Arr.length,
  ),
});

const observedSummary = (observations: readonly Observation[]): unknown =>
  pipe(
    observations,
    Arr.findFirst((entry) => entry.checkpoint === "summary"),
    Option.map(({ value }) => value),
    Option.getOrNull,
  );

const check = (observed: unknown, expected: Summary): Verdict =>
  differs(
    "summary",
    "a request is an error exactly when an Error log or an unhandled failure exists, and every unlogged failure leaves its stack once",
    observed,
    expected,
  ) ?? pass;

oracleProperty({
  id: "workers-otel.tail-sampling.outcome",
  owns: [
    "src/tail-sampling/outcome.ts#createOutcomeTracker",
    "src/tail-sampling/outcome.ts#bufferLogger",
    "src/tail-sampling/buffer.ts#createTailSampleBuffer",
  ],
  law: {
    statement:
      "hasError is true when the buffer holds an Error log or the request ends with a failure other than a Response under 500, a 404 or an interruption; a failure no Error log recorded adds one Error log with exception.type, exception.message and exception.stacktrace; an Error log whose failed values were already logged carries exception.repeated instead; an interrupted request gets no status; a span whose failure is such an answer counts as ok; logs and spans past the size limit, and Error logs past 1.2 times the limit, are dropped and counted.",
    authority: AUTHORITY,
    limits: "Deterministic scenarios with tailSampleRate 0 and no verify marker.",
  },
  histories: { enumerated: SCENARIOS },
  model: (scenario) => caseOf(scenario).expected,
  driver: (scenario, observe) => {
    const events: WideEvent[] = [];
    return caseOf(scenario)
      .request()
      .pipe(
        withTailSampling({
          service: "svc",
          tailSampleRate: NO_AMOUNT,
          sampleRoll: () => SINGLE_UNIT,
          onFlush: (event) => {
            events.push(event);
          },
        }),
        Effect.exit,
        Effect.andThen(
          Effect.sync(() => {
            observe(
              "summary",
              pipe(Arr.head(events), Option.match({ onNone: () => UNFLUSHED, onSome: summaryOf })),
            );
          }),
        ),
        Effect.runPromise,
      );
  },
  check: (_plan, observations, expected) => check(observedSummary(observations), expected),
});
