import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Option, pipe } from "effect";
import { array, boolean, constantFrom, record } from "fast-check";

import { flatten } from "./event.ts";
import { occurrencesOf, suppressedOf } from "./occurrences.ts";
import type { Occurrence, ReadEvent } from "./occurrences.ts";

/** @hime5 cloudflare-logs.issues.occurrences.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.issues.occurrences.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.issues.occurrences.test.max-logs */
const MAX_LOGS = 5;

/** @hime5 cloudflare-logs.issues.occurrences.test.no-logs */
const NO_LOGS = 0;

/** @hime5 cloudflare-logs.issues.occurrences.test.suppressed-count */
const SUPPRESSED_COUNT = 3;

/** @hime5 cloudflare-logs.issues.occurrences.test.error-severity */
const ERROR_SEVERITY = 17;

/** @hime5 cloudflare-logs.issues.occurrences.test.warn-severity */
const WARN_SEVERITY = 13;

/** @hime5 cloudflare-logs.issues.occurrences.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.issues.occurrences.test.event-id */
const EVENT_ID = "event-1";

/** @hime5 cloudflare-logs.issues.occurrences.test.kind */
type Kind = "wide" | "exception" | "http-status" | "runner" | "browser" | "suppressed" | "info";

/** @hime5 cloudflare-logs.issues.occurrences.test.kinds */
const KINDS: readonly Kind[] = [
  "wide",
  "exception",
  "http-status",
  "runner",
  "browser",
  "suppressed",
  "info",
];

/** @hime5 cloudflare-logs.issues.occurrences.test.levels */
const LEVELS: readonly string[] = ["Error", "Fatal", "Warn", "Info"];

/** @hime5 cloudflare-logs.issues.occurrences.test.log-plan */
interface LogPlan {
  readonly level: string;
  readonly repeated: boolean;
}

/** @hime5 cloudflare-logs.issues.occurrences.test.event-plan */
interface EventPlan {
  readonly kind: Kind;
  readonly logs: readonly LogPlan[];
  readonly typed: boolean;
}

/** @hime5 cloudflare-logs.issues.occurrences.test.shown */
interface Shown {
  readonly id: string;
  readonly side: string;
  readonly type: string;
}

const repeatedOf = (log: LogPlan): Readonly<Record<string, unknown>> => {
  if (log.repeated) {
    return { "exception.repeated": true };
  }
  return {};
};

const browserAttributes = (typed: boolean): unknown => {
  if (typed) {
    return { exception: { type: "TypeError", message: "x is undefined", stacktrace: "" } };
  }
  return { exception: { message: "x is undefined" } };
};

const browserType = (typed: boolean): string => {
  if (typed) {
    return "TypeError";
  }
  return "(no type)";
};

const logOf = (log: LogPlan, index: number): Readonly<Record<string, unknown>> => ({
  level: log.level,
  message: `failed ${String(index)}`,
  "exception.type": "TypeError",
  "exception.message": "x is undefined",
  "exception.stacktrace": "TypeError: x is undefined\n    at run (file:///bundle/index.js:1:2)",
  ...repeatedOf(log),
});

const sourceOf = (plan: EventPlan): unknown => {
  const sources: Readonly<Record<Kind, unknown>> = {
    wide: {
      event: "wide_event",
      hasError: true,
      route: "/todos",
      statusCode: 500,
      logs: pipe(plan.logs, Arr.map(logOf)),
    },
    exception: {
      error: { name: "Error", message: "hung", stack: "" },
      worker: { script_name: "app" },
    },
    "http-status": { error: { name: "Error", message: "500" } },
    runner: {
      "exception.type": "Error",
      "exception.message": "store failed",
      "exception.stacktrace": "Error: store failed",
    },
    browser: {
      severityNumber: ERROR_SEVERITY,
      body: "click failed",
      attributes: browserAttributes(plan.typed),
    },
    suppressed: {
      severityNumber: WARN_SEVERITY,
      body: "plover.suppressed",
      attributes: { plover: { suppressed_count: SUPPRESSED_COUNT, fingerprint: "abc" } },
    },
    info: { severityNumber: WARN_SEVERITY, body: "fine" },
  };
  const annotated: readonly Kind[] = ["wide", "runner", "browser", "suppressed", "info"];
  if (Arr.contains(annotated, plan.kind)) {
    return { annotations: sources[plan.kind] };
  }
  return sources[plan.kind];
};

const metadataOf = (kind: Kind): Readonly<Record<string, unknown>> => {
  if (kind === "exception") {
    return { "$metadata.type": "exception", "$metadata.origin": "exception" };
  }
  if (kind === "http-status") {
    return { "$metadata.type": "exception", "$metadata.origin": "http-status" };
  }
  if (kind === "runner") {
    return { "$metadata.type": "cf-worker", "$metadata.level": "ERROR" };
  }
  return { "$metadata.type": "cf-worker", "$metadata.level": "INFO" };
};

const eventOf = (plan: EventPlan): ReadEvent => {
  const source = sourceOf(plan);
  return {
    id: EVENT_ID,
    time: SINGLE_UNIT,
    source,
    flat: {
      ...flatten(source),
      ...metadataOf(plan.kind),
      "$metadata.id": EVENT_ID,
      "$workers.scriptName": "app",
    },
  };
};

const expectedOf = (plan: EventPlan): readonly Shown[] => {
  if (plan.kind === "wide") {
    const failed = pipe(
      plan.logs,
      Arr.map((log, index) => ({ log, index })),
      Arr.filter(({ log }) => (log.level === "Error" || log.level === "Fatal") && !log.repeated),
    );
    if (failed.length === NO_LOGS) {
      return [{ id: EVENT_ID, side: "worker", type: "(no exception)" }];
    }
    return pipe(
      failed,
      Arr.map(({ index }) => ({
        id: `${EVENT_ID}#${String(index)}`,
        side: "worker",
        type: "TypeError",
      })),
    );
  }
  const single: Readonly<Record<Kind, readonly Shown[]>> = {
    wide: [],
    exception: [{ id: EVENT_ID, side: "worker", type: "Error" }],
    "http-status": [],
    runner: [{ id: EVENT_ID, side: "worker", type: "Error" }],
    browser: [{ id: EVENT_ID, side: "browser", type: browserType(plan.typed) }],
    suppressed: [],
    info: [],
  };
  return single[plan.kind];
};

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

/** @hime5 cloudflare-logs.issues.occurrences.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

const checkField = ({ observations, checkpoint, law, expected }: FieldCheck): Verdict =>
  differs(checkpoint, law, observedAt(observations, checkpoint), expected) ?? pass;

const combineVerdicts = (verdicts: readonly Verdict[]): Verdict => {
  for (const verdict of verdicts) {
    if (verdict.kind === "violation") {
      return verdict;
    }
  }
  return pass;
};

/** @hime5 cloudflare-logs.issues.occurrences.test.log-plan-arb */
const logPlanArb = record({ level: constantFrom(...LEVELS), repeated: boolean() });

/** @hime5 cloudflare-logs.issues.occurrences.test.event-plan-arb */
const eventPlanArb = record({
  kind: constantFrom(...KINDS),
  logs: array(logPlanArb, {
    minLength: NO_LOGS,
    maxLength: MAX_LOGS,
  }),
  typed: boolean(),
});

oracleProperty({
  id: "cloudflare-logs.issues.occurrences",
  owns: ["src/issues/occurrences.ts#occurrencesOf", "src/issues/occurrences.ts#suppressedOf"],
  law: {
    statement:
      "occurrencesOf counts one failure for each Error or Fatal log of a failed wide event that is not marked exception.repeated, with the event id and the index of the log, or one failure without an exception when the wide event has no such log; one failure for an exception event whose origin is not http-status, for an Error log of the runner with an exception, and for an Error log of the browser, whose type is (no type) when it has none; and none for the count of the failures a page did not send, which suppressedOf reads instead.",
    authority: "masseater/masseater.dev#2385, 6. 集計",
    limits:
      "Evaluated on generated events of each branch of the query, wide events with generated Error, Fatal, Warn and Info logs, some marked repeated.",
  },
  histories: { arbitrary: eventPlanArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (plan) => ({
    occurrences: expectedOf(plan),
    suppressed: pipe(
      Option.liftPredicate(SUPPRESSED_COUNT, () => plan.kind === "suppressed"),
      Arr.fromOption,
    ),
  }),
  driver: (plan, observe) => {
    const event = eventOf(plan);
    observe(
      "occurrences",
      Arr.map(occurrencesOf(event), ({ id, side, type }: Occurrence) => ({ id, side, type })),
    );
    observe(
      "suppressed",
      pipe(
        suppressedOf(event),
        Option.map(({ count }) => count),
        Arr.fromOption,
      ),
    );
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "occurrences",
        law: "each branch gives its failures",
        expected: expected.occurrences,
      }),
      checkField({
        observations,
        checkpoint: "suppressed",
        law: "only the count of a page is read as suppressed",
        expected: expected.suppressed,
      }),
    ]),
});
