import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Effect, Option, Predicate, String as Str, pipe } from "effect";
import {
  array,
  boolean,
  constant,
  constantFrom,
  double,
  integer,
  oneof,
  record,
  string,
} from "fast-check";

import type { WideEvent } from "./decision.ts";
import {
  DEFAULT_SLOW_THRESHOLD_MS,
  DEFAULT_TAIL_SAMPLE_RATE,
  TRACE_VERIFY_HEADER,
  formatWideEvent,
  shouldFlushTailSample,
} from "./decision.ts";
import { withTailSampling } from "./effect.ts";

/** @hime5 workers-otel.test.tail-sampling.runs */
const RUNS = 100;

/** @hime5 workers-otel.test.tail-sampling.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 workers-otel.test.tail-sampling.no-entries */
const NO_ENTRIES = 0;

/** @hime5 workers-otel.test.tail-sampling.origin */
const ORIGIN = 0;

/** @hime5 workers-otel.test.tail-sampling.no-amount */
const NO_AMOUNT = 0;

/** @hime5 workers-otel.test.tail-sampling.start-index */
const START_INDEX = 0;

/** @hime5 workers-otel.test.tail-sampling.place-step */
const PLACE_STEP = 1;

/** @hime5 workers-otel.test.tail-sampling.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 workers-otel.test.tail-sampling.error-status */
const ERROR_STATUS = 400;

/** @hime5 workers-otel.test.tail-sampling.server-error */
const SERVER_ERROR = 500;

/** @hime5 workers-otel.test.tail-sampling.default-slow-ms */
const EXPECTED_SLOW_MS = 1000;

/** @hime5 workers-otel.test.tail-sampling.default-rate */
const EXPECTED_RATE = 0.01;

/** @hime5 workers-otel.test.tail-sampling.authority */
const AUTHORITY =
  "masseater/masseater.dev#2310 Section 3 and masseater/masseater.dev#2281 Section 4";

/** @hime5 workers-otel.test.tail-sampling.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

const checkField = ({ observations, checkpoint, law, expected }: FieldCheck): Verdict =>
  differs(checkpoint, law, observedAt(observations, checkpoint), expected) ?? pass;

const markerPresent = (marker: Option.Option<string | boolean>): boolean =>
  Option.exists(marker, (value) => {
    if (Predicate.isBoolean(value)) {
      return value;
    }
    return Str.trim(value).length > NO_ENTRIES;
  });

const clampZero = (value: number): number => {
  if (value < ORIGIN) {
    return NO_AMOUNT;
  }
  return value;
};

/** @hime5 workers-otel.test.tail-sampling.opt-slow-arb */
const optSlowArb = oneof(
  constant(Option.none<number>()),
  integer({ min: 10, max: 3000 }).map((value) => Option.some(value)),
);

/** @hime5 workers-otel.test.tail-sampling.opt-rate-arb */
const optRateArb = oneof(
  constant(Option.none<number>()),
  double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }).map((value) =>
    Option.some(value),
  ),
);

/** @hime5 workers-otel.test.tail-sampling.opt-marker-arb */
const optMarkerArb = oneof(
  constant(Option.none<string | boolean>()),
  constantFrom<string | boolean>("", "   ", "verify-123", true, false).map((value) =>
    Option.some(value),
  ),
);

/** @hime5 workers-otel.test.tail-sampling.decision-arb */
const decisionArb = record({
  hasError: boolean(),
  statusCode: integer({ min: 100, max: 599 }),
  durationMs: integer({ min: 0, max: 5000 }),
  slowThresholdMs: optSlowArb,
  verifyMarker: optMarkerArb,
  sampleRoll: double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  tailSampleRate: optRateArb,
});

/** @hime5 workers-otel.test.tail-sampling.wrapper-arb */
const wrapperArb = record({
  service: string({ minLength: 1, maxLength: 16 }),
  fail: boolean(),
  statusCode: integer({ min: 200, max: 599 }),
  durationMs: integer({ min: -10, max: 2500 }),
  verifyMarker: optMarkerArb,
  sampleRoll: double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  tailSampleRate: double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  slowThresholdMs: integer({ min: 100, max: 2000 }),
  spanNames: array(string({ minLength: 1, maxLength: 12 }), { minLength: 0, maxLength: 3 }),
});

const effectiveStatusFor = (fail: boolean, statusCode: number): number => {
  if (fail) {
    return SERVER_ERROR;
  }
  return statusCode;
};

oracleProperty({
  id: "workers-otel.tail-sampling.decision",
  owns: [
    "src/tail-sampling/decision.ts#shouldFlushTailSample",
    "src/tail-sampling/decision.ts#formatWideEvent",
  ],
  law: {
    statement:
      "shouldFlushTailSample flushes iff hasError, statusCode >= 400, durationMs >= slowThresholdMs, verifyMarker is present, or sampleRoll < tailSampleRate; formatWideEvent clamps durationMs >= 0.",
    authority: AUTHORITY,
    limits: "Pure decision over finite numbers and string/boolean verification markers.",
  },
  histories: {
    arbitrary: decisionArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => {
    const threshold = Option.getOrElse(plan.slowThresholdMs, () => EXPECTED_SLOW_MS);
    const rate = Option.getOrElse(plan.tailSampleRate, () => EXPECTED_RATE);
    return {
      flush:
        plan.hasError ||
        plan.statusCode >= ERROR_STATUS ||
        plan.durationMs >= threshold ||
        markerPresent(plan.verifyMarker) ||
        plan.sampleRoll < rate,
      header: "x-trace-verify",
      defaultRate: EXPECTED_RATE,
      defaultSlow: EXPECTED_SLOW_MS,
      wideEventType: "wide_event",
    };
  },
  driver: (plan, observe) => {
    const slowPart = Option.match(plan.slowThresholdMs, {
      onNone: () => ({}),
      onSome: (slowThresholdMs) => ({ slowThresholdMs }),
    });
    const ratePart = Option.match(plan.tailSampleRate, {
      onNone: () => ({}),
      onSome: (tailSampleRate) => ({ tailSampleRate }),
    });
    const flush = shouldFlushTailSample({
      hasError: plan.hasError,
      statusCode: plan.statusCode,
      durationMs: plan.durationMs,
      verifyMarker: Option.getOrUndefined(plan.verifyMarker),
      sampleRoll: plan.sampleRoll,
      ...slowPart,
      ...ratePart,
    });
    const wide = formatWideEvent({
      service: "svc",
      statusCode: plan.statusCode,
      durationMs: plan.durationMs,
      hasError: plan.hasError,
      timestampMs: EXPECTED_SLOW_MS,
      logs: [],
      spans: [],
    });
    observe("summary", {
      flush,
      header: TRACE_VERIFY_HEADER,
      defaultRate: DEFAULT_TAIL_SAMPLE_RATE,
      defaultSlow: DEFAULT_SLOW_THRESHOLD_MS,
      wideEventType: wide.event,
    });
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "summary",
      law: "tail sampling decision and wide event formatting match specification",
      expected,
    }),
});

const makeClock = (durationMs: number): (() => number) => {
  let tick = NO_AMOUNT;
  return () => {
    if (tick === START_INDEX) {
      tick += PLACE_STEP;
      return EXPECTED_SLOW_MS;
    }
    tick += PLACE_STEP;
    return EXPECTED_SLOW_MS + durationMs;
  };
};

oracleProperty({
  id: "workers-otel.tail-sampling.wrapper",
  owns: ["src/tail-sampling/effect.ts#withTailSampling"],
  law: {
    statement:
      "withTailSampling evaluates the tail-sampling predicate in Effect.ensuring, emits 1 WideEvent containing buffered logs and spans when sampled, adds 1 Error log for a failure no log recorded, and emits 0 events when unsampled.",
    authority: AUTHORITY,
    limits: "Deterministic clock and sample roll over Effect execution.",
  },
  histories: {
    arbitrary: wrapperArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan) => {
    const status = effectiveStatusFor(plan.fail, plan.statusCode);
    const duration = clampZero(plan.durationMs);
    const shouldFlush =
      plan.fail ||
      status >= ERROR_STATUS ||
      duration >= plan.slowThresholdMs ||
      markerPresent(plan.verifyMarker) ||
      plan.sampleRoll < plan.tailSampleRate;
    if (!shouldFlush) {
      return { flushedCount: NO_AMOUNT, spanCount: NO_AMOUNT, logCount: NO_AMOUNT };
    }
    if (plan.fail) {
      return {
        flushedCount: SINGLE_UNIT,
        spanCount: plan.spanNames.length,
        logCount: PLACE_STEP + PLACE_STEP,
      };
    }
    return { flushedCount: SINGLE_UNIT, spanCount: plan.spanNames.length, logCount: SINGLE_UNIT };
  },
  driver: (plan, observe) => {
    const emitted: WideEvent[] = [];
    return Effect.gen(function* work() {
      yield* Effect.logInfo("request-step");
      for (const name of plan.spanNames) {
        yield* Effect.void.pipe(Effect.withSpan(name));
      }
      if (plan.fail) {
        return yield* Effect.fail("boom");
      }
      return { status: plan.statusCode };
    }).pipe(
      withTailSampling({
        service: plan.service,
        slowThresholdMs: plan.slowThresholdMs,
        tailSampleRate: plan.tailSampleRate,
        verifyMarker: Option.getOrUndefined(plan.verifyMarker),
        sampleRoll: () => plan.sampleRoll,
        now: makeClock(plan.durationMs),
        onFlush: (event) => {
          emitted.push(event);
        },
      }),
      Effect.result,
      Effect.andThen(
        Effect.sync(() => {
          const first = Arr.head(emitted);
          observe("result", {
            flushedCount: emitted.length,
            spanCount: pipe(
              first,
              Option.map((event) => event.spans.length),
              Option.getOrElse(() => NO_AMOUNT),
            ),
            logCount: pipe(
              first,
              Option.map((event) => event.logs.length),
              Option.getOrElse(() => NO_AMOUNT),
            ),
          });
        }),
      ),
      Effect.runPromise,
    );
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "result",
      law: "withTailSampling emits 1 wide event with buffered logs/spans when sampled and 0 otherwise",
      expected,
    }),
});
